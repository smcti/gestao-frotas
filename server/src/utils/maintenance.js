const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Regra padrão da frota, usada quando o registro não define um prazo próprio.
// Pode ajustar aqui sem mexer no resto do código.
const DEFAULT_RULES = {
  km: { interval: 10000, alertThreshold: 1000 }, // avisa faltando 1000km ou menos
  horas: { interval: 500, alertThreshold: 50 }, // avisa faltando 50h ou menos
  dias: { interval: 180, alertThreshold: 15 }, // avisa faltando 15 dias ou menos
};

/**
 * Calcula o prazo de UM item (óleo, ou uma peça específica) a partir do último registro dele.
 * - Se o registro tem prazo próprio (data e/ou km), usa SÓ o que foi informado.
 *   Ex: peça "a cada 24 meses" não vence por km. O campo não informado fica null.
 * - Se o registro não tem nenhum prazo, cai na regra padrão da frota (km/hora e dias).
 */
function computeItemStatus(record, unit) {
  const rule = DEFAULT_RULES[unit];
  const temPrazoProprio = record.nextDueDate != null || record.nextDueUsage != null;

  let nextDueDate = null;
  if (record.nextDueDate) {
    nextDueDate = new Date(record.nextDueDate);
  } else if (!temPrazoProprio) {
    nextDueDate = new Date(new Date(record.date).getTime() + DEFAULT_RULES.dias.interval * MS_PER_DAY);
  }

  let nextDueUsage = null;
  if (record.nextDueUsage != null) {
    nextDueUsage = record.nextDueUsage;
  } else if (!temPrazoProprio) {
    nextDueUsage = record.usageAtMaintenance + rule.interval;
  }

  const daysRemaining = nextDueDate
    ? Math.ceil((nextDueDate.getTime() - Date.now()) / MS_PER_DAY)
    : null;

  return { nextDueDate, nextDueUsage, daysRemaining, rule };
}

// Ordena por urgência: vencido > atenção > ok, e dentro de cada um, menos dias primeiro.
// Item sem prazo por data (daysRemaining null) vai pro fim do seu grupo.
const STATUS_ORDER = { vencido: 0, atencao: 1, ok: 2 };
function compareUrgency(a, b) {
  const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  if (s !== 0) return s;
  const da = a.daysRemaining ?? Infinity;
  const db = b.daysRemaining ?? Infinity;
  return da === db ? 0 : da < db ? -1 : 1;
}

/**
 * Recebe o veículo e a lista de registros dele (do mais novo pro mais velho não importa a ordem)
 * e monta o resumo de manutenção: um item pra óleo (se já houver lançamento) e um item por peça
 * distinta já registrada, cada um com seu próprio status.
 */
function buildMaintenanceSummary(vehicle, records) {
  const latestByItem = new Map();

  for (const r of records) {
    const name = (r.itemName || 'Item sem nome').trim().toLowerCase();
    const key = `${r.type}::${name}`;
    const current = latestByItem.get(key);
    if (!current || new Date(r.date) > new Date(current.date)) {
      latestByItem.set(key, r);
    }
  }

  const items = [...latestByItem.values()].map((r) => buildItem(r.itemName || 'Item sem nome', r, vehicle));

  const overallStatus = items.some((i) => i.status === 'vencido')
    ? 'vencido'
    : items.some((i) => i.status === 'atencao')
    ? 'atencao'
    : items.length > 0
    ? 'ok'
    : 'sem_registro';

  // Itens mais urgentes primeiro
  items.sort(compareUrgency);

  return { items, overallStatus };
}

function buildItem(label, record, vehicle) {
  const { nextDueDate, nextDueUsage, daysRemaining, rule } = computeItemStatus(record, vehicle.unit);
  const usageRemaining = nextDueUsage != null ? nextDueUsage - vehicle.currentUsage : null;

  // Só compara o que existe (null = esse item não vence por esse critério)
  const venceuPorData = daysRemaining != null && daysRemaining <= 0;
  const venceuPorUso = usageRemaining != null && usageRemaining <= 0;
  const pertoPorData = daysRemaining != null && daysRemaining <= DEFAULT_RULES.dias.alertThreshold;
  const pertoPorUso = usageRemaining != null && usageRemaining <= rule.alertThreshold;

  let status = 'ok';
  if (venceuPorData || venceuPorUso) {
    status = 'vencido';
  } else if (pertoPorData || pertoPorUso) {
    status = 'atencao';
  }

  return {
    label,
    type: record.type,
    lastDate: record.date,
    lastUsage: record.usageAtMaintenance,
    nextDueDate,
    nextDueUsage,
    daysRemaining,
    usageRemaining,
    status,
  };
}

module.exports = { buildMaintenanceSummary, compareUrgency, DEFAULT_RULES };
