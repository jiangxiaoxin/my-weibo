document.getElementById('close').onclick = () => window.close()
document.getElementById('retry').onclick = () => window.signInView.retry()
document.getElementById('expand').onclick = (e) => {
  e.target.textContent = e.target.textContent === '完整页面' ? '扫码模式' : '完整页面'
  window.signInView.toggle()
}
