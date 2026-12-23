// The forum inbox and account settings show the same notifications.
export function notificationLink(notification, esc) {
  const {id, actor, url, topicTitle, followedForum} = notification;
  const title = `<strong>${esc(topicTitle)}</strong>`;
  const message = followedForum
    ? `started a new topic in ${esc(followedForum)} · ${title}`
    : `mentioned or quoted you in ${title}`;
  return `<a data-notification="${id}" href="${esc(url)}">${esc(actor.author)} ${message}</a>`;
}

export function bindNotificationLinks(root, markRead, onError) {
  root.querySelectorAll('[data-notification]').forEach(link => {
    link.onclick = async event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      try {
        await markRead(Number(link.dataset.notification));
        window.dispatchEvent(new Event('dragon:alerts'));
        location.href = link.href;
      } catch (error) { onError(error); }
    };
  });
}
