/* 52 Weekends launch list: Brevo double opt-in, list 15. One handler for every .tae-signup form.
   Success is shown, and sign_up / generate_lead are sent to Google Analytics, only after Brevo confirms the submission.
   Brevo answers {"success":true} to ?isAjax=1 with CORS for this site. */
function submitSignup(action,body){
  return fetch(action+(action.indexOf('?')<0?'?':'&')+'isAjax=1',{method:'POST',body:body}).then(function(r){
    if(!r.ok) throw new Error('HTTP '+r.status);
    return r.json().catch(function(){return {success:true};});
  }).then(function(j){ if(j&&j.success===false) throw new Error('rejected'); return j; });
}
function track(name,params){ if(typeof gtag==='function') gtag('event',name,params); }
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
      var btn=form.querySelector('button[type=submit]');
      if(btn) btn.disabled=true;
      say('Sending...');
      submitSignup(form.getAttribute('action'),body).then(function(){
        if(btn) btn.textContent='Check your inbox';
        say(form.getAttribute('data-msg')||'Almost there. Check your inbox and click the link to confirm your place on the 52 Weekends launch list.');
        track('sign_up',{method:'52weekends_'+src});
        track('generate_lead',{method:'52weekends_'+src,currency:'USD',value:0});
      },function(){
        sent=false; if(btn) btn.disabled=false;
        say('Sorry, that did not go through. Please try again, or email hello@adventureseunice.com.');
        track('sign_up_failed',{method:'52weekends_'+src});
      });
    });
  });
})();
