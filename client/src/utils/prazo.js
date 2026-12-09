// Monta o texto "Faltam X dias ou Y km" só com o que o item tem.
// Peça com prazo só em meses não tem km (usageRemaining = null), e vice-versa.
export function textoRestante(item, unit) {
  const partes = [];
  if (item.daysRemaining != null) partes.push(`${Math.max(item.daysRemaining, 0)} dias`);
  if (item.usageRemaining != null) {
    partes.push(`${Math.max(item.usageRemaining, 0).toLocaleString('pt-BR')} ${unit}`);
  }
  return partes.join(' ou ');
}

// Mesma ordem do backend: vencido > atenção > ok, depois menos dias primeiro (sem data vai pro fim)
const STATUS_ORDER = { vencido: 0, atencao: 1, ok: 2 };
export function compararUrgencia(a, b) {
  const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  if (s !== 0) return s;
  const da = a.daysRemaining ?? Infinity;
  const db = b.daysRemaining ?? Infinity;
  return da === db ? 0 : da < db ? -1 : 1;
}
