const params = new URLSearchParams(location.search);
if (params.has('session')) {
  import('./public-session.js');
} else if (params.has('staff') || (!params.has('demo') && !params.has('event'))) {
  import('./workspace.js');
} else {
  import('./app.js');
  const link = document.createElement('a');
  link.href = '?staff';
  link.textContent = 'Staff sign-in';
  document.querySelector('footer').append(document.createElement('br'), link);
}
