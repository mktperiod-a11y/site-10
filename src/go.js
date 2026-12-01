// 이동 페이지: 뒤집은 base64를 풀어 공식 사이트로 이동(보안 수단 아님)
(function () {
  var el = document.getElementById('go');
  if (!el) return;
  try {
    var u = atob(el.getAttribute('data-u').split('').reverse().join(''));
    if (/^https:\/\//.test(u)) { el.textContent = '공식 사이트로 이동하는 중이에요…'; location.replace(u); }
  } catch (e) { el.textContent = '이동할 수 없어요. 상세 페이지로 돌아가 주세요.'; }
})();
