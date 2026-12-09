// O Express 4 não captura erros lançados dentro de funções async.
// Sem isso, um erro (ex: ID inválido na URL) vira "promise rejeitada" e o Node derruba o servidor.
// Esse wrapper pega o erro e manda pro middleware de erro do index.js.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
