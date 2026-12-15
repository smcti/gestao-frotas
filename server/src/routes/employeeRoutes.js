const express = require('express');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

// Lista todos os funcionários cadastrados
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const employees = await Employee.find().sort({ createdAt: -1 });
    res.json(employees);
  })
);

// Cadastra um novo funcionário (email + papel)
router.post('/', async (req, res) => {
  try {
    const { email, role } = req.body;
    const employee = await Employee.create({
      email: (email || '').toLowerCase().trim(),
      role,
      addedBy: req.user.id,
    });
    res.status(201).json(employee);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Esse e-mail já está cadastrado' });
    }
    res.status(400).json({ message: err.message });
  }
});

// Muda o papel de um funcionário
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const { role } = req.body;
    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true, runValidators: true } // runValidators: só aceita oleo/peca/admin
    );
    if (!employee) return res.status(404).json({ message: 'Funcionário não encontrado' });
    res.json(employee);
  })
);

// Remove o acesso de um funcionário
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const employee = await Employee.findByIdAndDelete(req.params.id);
    if (!employee) return res.status(404).json({ message: 'Funcionário não encontrado' });

    // LGPD: quem saiu não precisa mais ter e-mail, foto e ID do Google guardados.
    // O nome fica, porque o histórico de manutenções mostra "lançado por <nome>".
    // E-mail e googleId são obrigatórios e únicos no model, então viram um marcador único
    // (se a pessoa for cadastrada de novo, o login cria um usuário novo sem conflito).
    const user = await User.findOne({ email: employee.email });
    if (user) {
      user.email = `removido-${user._id}`;
      user.googleId = `removido-${user._id}`;
      user.avatar = undefined;
      user.role = null;
      await user.save();
    }

    res.json({ message: 'Acesso removido' });
  })
);

module.exports = router;
