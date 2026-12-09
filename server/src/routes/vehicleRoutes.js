const express = require('express');
const mongoose = require('mongoose');
const Vehicle = require('../models/Vehicle');
const MaintenanceRecord = require('../models/MaintenanceRecord');
const ServiceType = require('../models/ServiceType');
const { requireAuth, requireRole } = require('../middleware/auth');
const { buildMaintenanceSummary, compareUrgency } = require('../utils/maintenance');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(requireAuth);

// Converte o km/hora recebido em número válido (>= 0). Vazio, texto ou negativo => null.
// Importante: Number('') dá 0, por isso o vazio precisa ser tratado antes.
function parseUsage(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

async function summaryFor(vehicle) {
  const records = await MaintenanceRecord.find({ vehicle: vehicle._id });
  const summary = buildMaintenanceSummary(vehicle, records);
  return { ...vehicle.toObject(), ...summary };
}

// Lista todos os veículos com o resumo de manutenção (usado na tela de Veículos)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const vehicles = await Vehicle.find().sort({ plate: 1 });
    const withSummary = await Promise.all(vehicles.map(summaryFor));
    res.json(withSummary);
  })
);

// Veículos com algum item em atenção/vencido, ordenados por urgência (usado no Dashboard)
router.get(
  '/alertas',
  asyncHandler(async (req, res) => {
    const vehicles = await Vehicle.find();
    const withSummary = await Promise.all(vehicles.map(summaryFor));
    const alertas = withSummary
      .filter((v) => v.overallStatus === 'atencao' || v.overallStatus === 'vencido')
      .sort((a, b) => compareUrgency(a.items[0], b.items[0]));
    res.json(alertas);
  })
);

// Cadastra um novo veículo (qualquer usuário autorizado pode cadastrar)
router.post('/', async (req, res) => {
  try {
    const { plate, unit, currentUsage } = req.body;
    const vehicle = await Vehicle.create({
      plate,
      unit,
      currentUsage: Number(currentUsage) || 0,
      createdBy: req.user.id,
    });
    res.status(201).json(await summaryFor(vehicle));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Já existe um veículo cadastrado com essa placa' });
    }
    res.status(400).json({ message: err.message });
  }
});

// Edita placa/unidade do veículo
router.put('/:id', async (req, res) => {
  try {
    const { plate, unit } = req.body;
    const vehicle = await Vehicle.findByIdAndUpdate(
      req.params.id,
      { plate, unit },
      { new: true, runValidators: true }
    );
    if (!vehicle) return res.status(404).json({ message: 'Veículo não encontrado' });
    res.json(await summaryFor(vehicle));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Já existe um veículo cadastrado com essa placa' });
    }
    res.status(400).json({ message: err.message });
  }
});

// Remove um veículo e seu histórico (só o admin, pra evitar exclusão sem querer)
router.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const vehicle = await Vehicle.findByIdAndDelete(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Veículo não encontrado' });
    await MaintenanceRecord.deleteMany({ vehicle: vehicle._id });
    res.json({ message: 'Veículo removido com sucesso' });
  })
);

// Detalhe de um veículo (resumo de manutenção)
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Veículo não encontrado' });
    res.json(await summaryFor(vehicle));
  })
);

// Atualiza só o km/hora atual do veículo (sem lançar manutenção) — mantém os avisos em dia
router.put(
  '/:id/km',
  asyncHandler(async (req, res) => {
    const novoUso = parseUsage(req.body.currentUsage);
    if (novoUso === null) {
      return res.status(400).json({ message: 'Informe um km/hora válido' });
    }

    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Veículo não encontrado' });

    // Diminuir o km normalmente é erro de digitação. Só aceita se o usuário confirmar (forcar = true).
    if (novoUso < vehicle.currentUsage && !req.body.forcar) {
      return res.status(409).json({
        message: `O valor informado (${novoUso}) é menor que o atual (${vehicle.currentUsage}).`,
        precisaConfirmar: true,
      });
    }

    vehicle.currentUsage = novoUso;
    await vehicle.save();
    res.json(await summaryFor(vehicle));
  })
);

// Histórico completo de manutenções do veículo (todo mundo pode ver, óleo e peça juntos)
router.get(
  '/:id/manutencoes',
  asyncHandler(async (req, res) => {
    const records = await MaintenanceRecord.find({ vehicle: req.params.id })
      .populate('registeredBy', 'name')
      .sort({ date: -1 });
    res.json(records);
  })
);

// Lança uma manutenção com um ou mais itens de uma vez (ex: óleo + engraxamento juntos).
// Óleo só lança tipo óleo, peça só lança tipo peça. Admin lança os dois.
router.post(
  '/:id/manutencoes',
  requireRole('oleo', 'peca', 'admin'),
  asyncHandler(async (req, res) => {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Veículo não encontrado' });

    const { type, usageAtMaintenance, description, items } = req.body;

    if (!['oleo', 'peca'].includes(type)) {
      return res.status(400).json({ message: 'Tipo de manutenção inválido' });
    }
    if (req.user.role !== 'admin' && type !== req.user.role) {
      return res.status(403).json({ message: 'Você só pode lançar manutenções do seu tipo' });
    }

    const usage = parseUsage(usageAtMaintenance);
    if (usage === null) {
      return res.status(400).json({ message: 'Informe um km/hora válido' });
    }

    // Valida TUDO antes de gravar qualquer coisa (evita lançamento salvo pela metade)
    const validItems = (Array.isArray(items) ? items : [])
      .map((item) => ({ ...item, name: (item?.name || '').trim() }))
      .filter((item) => item.name);

    if (validItems.length === 0) {
      return res.status(400).json({ message: 'Selecione ou digite pelo menos um item' });
    }

    const batchId = new mongoose.Types.ObjectId();
    const docs = validItems.map((item) => ({
      vehicle: vehicle._id,
      batchId,
      type,
      usageAtMaintenance: usage,
      description,
      itemName: item.name,
      nextDueDate: item.nextDueDate || null,
      nextDueUsage: parseUsage(item.nextDueUsage),
      registeredBy: req.user.id,
    }));

    // insertMany valida todos os documentos antes de enviar: se um tiver erro, nenhum é gravado
    const created = await MaintenanceRecord.insertMany(docs);

    // Guarda os nomes no catálogo pra aparecer pronto da próxima vez (não duplica se já existir)
    for (const item of validItems) {
      await ServiceType.findOneAndUpdate(
        { type, name: item.name },
        { type, name: item.name, createdBy: req.user.id },
        { upsert: true, setDefaultsOnInsert: true }
      );
    }

    // Só avança o km do veículo. Um lançamento atrasado (km menor) não pode voltar o km atual.
    if (usage > vehicle.currentUsage) {
      vehicle.currentUsage = usage;
      await vehicle.save();
    }

    res.status(201).json(created);
  })
);

module.exports = router;
