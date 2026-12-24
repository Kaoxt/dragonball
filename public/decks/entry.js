const params=new URLSearchParams(location.search);
const view=params.get('view');
const accountAction=params.get('deck')||params.get('new')==='1'||params.get('import')==='1';
if(view==='library'||view==='builder'||(!view&&accountAction)){
  await import('./decks.js?v=20261224-public-default');
}else{
  const {showDirectory}=await import('./directory.js?v=20261224-public-default');
  showDirectory(params);
}
