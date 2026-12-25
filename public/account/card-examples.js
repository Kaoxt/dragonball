// The rulebook only needs a handful of examples. Keep its static URLs local
// to the diagrams so reading the rules doesn't require the entire catalog.
function showExamples(){
 const classic=document.documentElement.dataset.cardView==='classic';
 for(const image of document.querySelectorAll('img[data-score][data-v3]')){
  const src=classic?image.dataset.score:image.dataset.v3;
  if(image.getAttribute('src')!==src)image.src=src;
 }
}
await window.DragonSession?.ready;
showExamples();
window.addEventListener('dragon:card-view-change',showExamples);
