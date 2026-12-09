const Employee = require('../models/Employee');

function isBootstrapAdmin(email) {
  const bootstrapEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL || '').toLowerCase();
  return !!bootstrapEmail && (email || '').toLowerCase() === bootstrapEmail;
}

/**
 * Descobre o papel (role) de um e-mail no momento do login.
 * - O e-mail definido em ADMIN_BOOTSTRAP_EMAIL sempre vira admin automaticamente
 *   (garante que sempre tem alguém pra gerenciar os funcionários pelo sistema).
 * - Todos os outros precisam estar cadastrados na tela de Funcionários (pelo admin).
 * - Quem não está cadastrado não consegue entrar no sistema.
 */
async function resolveRole(email) {
  const e = (email || '').toLowerCase();

  if (isBootstrapAdmin(e)) {
    await Employee.findOneAndUpdate(
      { email: e },
      { email: e, role: 'admin' },
      { upsert: true, setDefaultsOnInsert: true }
    );
    return 'admin';
  }

  const employee = await Employee.findOne({ email: e });
  return employee ? employee.role : null;
}

/**
 * Papel ATUAL do e-mail, consultado no banco a cada requisição (só leitura).
 * Assim, se o admin remover alguém ou trocar o papel, vale na hora — não espera o token vencer.
 */
async function getCurrentRole(email) {
  const e = (email || '').toLowerCase();
  if (isBootstrapAdmin(e)) return 'admin';
  const employee = await Employee.findOne({ email: e });
  return employee ? employee.role : null;
}

module.exports = { resolveRole, getCurrentRole };
