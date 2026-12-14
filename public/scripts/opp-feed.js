// Homepage opportunity feed: drop cards whose deadline passed since the last rebuild, keep the
// count honest, hide the section when nothing is open, and wire the previous/next buttons.
(function(){
  var feed=document.querySelector('[data-opp-feed]');if(!feed)return;
  var now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
  var cards=feed.querySelectorAll('[data-opp-card]'),left=0;
  for(var i=0;i<cards.length;i++){var due=cards[i].dataset.due;if(due&&due<today)cards[i].remove();else left++;}
  var count=feed.querySelector('[data-opp-count]');if(count)count.textContent=left;
  if(left===0){feed.hidden=true;return;}
  var track=feed.querySelector('.opp-track');
  function step(dir){var card=track.querySelector('[data-opp-card]');var w=card?card.getBoundingClientRect().width+parseFloat(getComputedStyle(track).columnGap||0):track.clientWidth;track.scrollBy({left:dir*w,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
  function sync(){var max=track.scrollWidth-track.clientWidth-2;feed.querySelector('[data-opp-prev]').disabled=track.scrollLeft<=2;feed.querySelector('[data-opp-next]').disabled=track.scrollLeft>=max;}
  feed.querySelector('[data-opp-prev]').addEventListener('click',function(){step(-1)});
  feed.querySelector('[data-opp-next]').addEventListener('click',function(){step(1)});
  track.addEventListener('scroll',sync,{passive:true});window.addEventListener('resize',sync);sync();
})();
