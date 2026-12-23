import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyConnect4Move,
  applyRpsMove,
  applyTicTacToeMove,
  createInitialDmGame,
  encodeDmGame,
  extractDmGameFromText,
  pickDemoBotMove,
} from './dmGames';

test('Tic-Tac-Toe validates turn order and detects 3-in-a-row winner', () => {
  let g = createInitialDmGame('tictactoe', 'sora', 'kaelen');
  assert.equal(g.nextTurn, 1);

  // Wrong turn rejected
  assert.equal(applyTicTacToeMove(g, 2, 0), null);

  g = applyTicTacToeMove(g, 1, 0)!;
  g = applyTicTacToeMove(g, 2, 3)!;
  g = applyTicTacToeMove(g, 1, 1)!;
  g = applyTicTacToeMove(g, 2, 4)!;
  g = applyTicTacToeMove(g, 1, 2)!;

  assert.equal(g.winner, 1);
  assert.deepEqual(g.winningCells, [0, 1, 2]);
});

test('Connect 4 drops discs to bottom row and detects vertical 4-in-a-row', () => {
  let g = createInitialDmGame('connect4', 'sora', 'kaelen');
  for (let i = 0; i < 3; i++) {
    g = applyConnect4Move(g, 1, 2)!;
    g = applyConnect4Move(g, 2, 3)!;
  }
  g = applyConnect4Move(g, 1, 2)!;
  assert.equal(g.winner, 1);
  assert.equal(g.winningCells?.length, 4);
});

test('Rock Paper Scissors keeps picks hidden until both players lock in and scores best of 3', () => {
  let g = createInitialDmGame('rps', 'sora', 'kaelen');
  g = applyRpsMove(g, 1, 'rock')!;
  assert.equal(g.rpsChoice1, 'rock');
  assert.equal(g.rpsLastReveal, null);

  g = applyRpsMove(g, 2, 'scissors')!;
  assert.equal(g.rpsChoice1, null);
  assert.equal(g.rpsChoice2, null);
  assert.equal(g.rpsScore1, 1);
  assert.equal(g.rpsLastReveal?.winner, 1);

  g = applyRpsMove(g, 1, 'paper')!;
  g = applyRpsMove(g, 2, 'rock')!;
  assert.equal(g.rpsScore1, 2);
  assert.equal(g.winner, 1);
});

test('dmGames wire encode/decode round-trips cleanly and demo bot responds validly', () => {
  let g = createInitialDmGame('tictactoe', 'sora', 'kaelen');
  g = applyTicTacToeMove(g, 1, 0)!;
  const botNext = pickDemoBotMove(g, 2)!;
  assert.equal(botNext.moveCount, 2);
  assert.equal(botNext.nextTurn, 1);

  const wire = encodeDmGame(botNext);
  const { cleanText, dmGame } = extractDmGameFromText(wire);
  assert.equal(cleanText, '');
  assert.deepEqual(dmGame, botNext);
});
