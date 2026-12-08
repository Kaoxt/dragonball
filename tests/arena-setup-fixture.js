import {act} from '../public/game.js';
// Combat tests require seat 0's first turn. Coin randomness and both real
// outcomes are tested independently in arena-first-player.test.js.
export function finishFirstPlayer(game) {
  if(game.status==='setup'&&game.firstPlayer?.method==='rps')act(game,0,{type:'flipFirst'});
  if(game.firstPlayer?.method==='coin'&&game.turnNumber===1&&game.phase==='Draw') {
    game.turn=0;game.firstPlayer.winner=0;game.firstPlayer.face='heads';
  }
}
