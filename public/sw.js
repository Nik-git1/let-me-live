self.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('🌱 Poplu needs you!',{
  body:'A new round has started. Come see what everyone voted for!', tag:'garden'
})))
self.addEventListener('notificationclick',e=>{
  e.notification.close()
  e.waitUntil(clients.openWindow('/'))
})
