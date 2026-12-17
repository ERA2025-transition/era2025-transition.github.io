/* 52 Weekends launch list: Brevo double opt-in, list 15. One handler for every .tae-signup form. */
(function(){
  var q=new URLSearchParams(window.location.search);
  var d=new Date(),p=function(n){return (n<10?'0':'')+n;};
  var today=d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
  document.querySelectorAll('form.tae-signup').forEach(function(form){
    var msg=form.querySelector('.tae-msg');
    var src=form.getAttribute('data-source')||'site';
    ['UTM_SOURCE','UTM_MEDIUM','UTM_CAMPAIGN','UTM_CONTENT'].forEach(function(n){var v=q.get(n.toLowerCase()); if(v&&form.elements[n]) form.elements[n].value=v;});
    if(form.elements['LEAD_DAY']) form.elements['LEAD_DAY'].value=today;
    var sent=false;
    form.addEventListener('submit',function(e){
      e.preventDefault();
      var email=form.elements['EMAIL'], optin=form.elements['OPT_IN'];
      var say=function(t){ if(msg) msg.textContent=t; };
      if(!email.value||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value)){say('Please enter a valid email address.');email.focus();return;}
      if(optin&&!optin.checked){say('Please tick the box to confirm you would like our emails.');return;}
      if(sent) return; sent=true;
      var body=new URLSearchParams();
      new FormData(form).forEach(function(v,k){ if(v!==''||k==='email_address_check') body.append(k,v); });
      var posted=false;
      var done=function(){ var b=form.querySelector('button[type=submit]'); if(b){b.disabled=true;b.textContent='Check your inbox';} say(form.getAttribute('data-msg')||'Almost there. Check your inbox and click the link to confirm your place on the 52 Weekends launch list.'); };
      var go=function(){ if(posted) return; posted=true; fetch(form.getAttribute('action'),{method:'POST',mode:'no-cors',body:body}).then(done,done); };
      if(typeof gtag==='function'){
        gtag('event','sign_up',{method:'52weekends_'+src});
        gtag('event','generate_lead',{method:'52weekends_'+src,currency:'USD',value:0,event_callback:go});
        setTimeout(go,800);
      } else { go(); }
    });
  });
})();
