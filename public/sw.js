self.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('let-me-live',{
  body:'The next garden vote is open. How are the leaves looking?', tag:'garden'
})))
self.addEventListener('notificationclick',e=>{
  e.notification.close()
  e.waitUntil(clients.openWindow('/'))
})
