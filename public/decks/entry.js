const params=new URLSearchParams(location.search);
if(params.get('view')==='public'){
  const {showDirectory}=await import('./directory.js');
  showDirectory(params);
}else{
  await import('./decks.js?v=20261224-public');
}
