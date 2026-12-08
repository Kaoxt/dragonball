import {act} from '../public/game.js';
// Combat fixtures resolve matching-alignment setup deterministically for seat 0.
export function finishFirstPlayer(game) {
  if(game.status==='setup'&&game.firstPlayer?.method==='rps') {
    act(game,0,{type:'firstChoice',round:game.firstPlayer.round,choice:'rock'});
    act(game,1,{type:'firstChoice',round:game.firstPlayer.round,choice:'scissors'});
  }
}
