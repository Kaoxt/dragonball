// Finished foil files are optional; other cards retain their usual download.
export function finishDownload(card, finish) {
  const foil = finish === 'foil' && Boolean(card.foilDownloadImage);
  return {
    href: foil ? card.foilDownloadImage : card.downloadImage || card.image,
    filename: `${card.id}${foil ? '-foil' : ''}.webp`
  };
}
