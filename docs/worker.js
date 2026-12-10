importScripts("./ai.js");

self.onmessage = function (event) {
  const { id, board, player, agent, options } = event.data;
  const result = self.Connect4AI.chooseMove(board, player, agent, options);
  self.postMessage({ id, result });
};
