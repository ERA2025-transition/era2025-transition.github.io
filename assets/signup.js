/* 52 Weekends launch list: Brevo double opt-in, list 15, via /api/launchlist.
   Success is shown only when the server confirms; errors keep the form usable so people can retry.
   Without JavaScript the form still posts to its Brevo action as a fallback. */
(function(){
  var q=new URLSearchParams(window.location.search);
  document.querySelectorAll('form.tae-signup').forEach(function(form){
    var msg=form.querySelector('.tae-msg'), btn=form.querySelector('button[type=submit]');
    var label=btn?btn.textContent:'';
    var src=form.getAttribute('data-source')||'site';
    var busy=false, ok=false;
    var say=function(t,isErr){ if(!msg) return; msg.textContent=t; msg.style.color=isErr?'#9B2C2C':''; };
    form.addEventListener('submit',function(e){
      e.preventDefault();
      if(busy||ok) return;
      var email=form.elements['EMAIL'], optin=form.elements['OPT_IN'];
      if(!email.value||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())){say('Please enter a valid email address.',true);email.focus();return;}
      if(optin&&!optin.checked){say('Please tick the box to confirm you would like our emails.',true);return;}
      busy=true; if(btn){btn.disabled=true;btn.textContent='Sending\u2026';} say('');
      var hp=form.elements['email_address_check'];
      var body={email:email.value.trim(),consent:true,website:hp?hp.value:'',source:src,campaign:(form.elements['CAMPAIGN']&&form.elements['CAMPAIGN'].value)||'weekends2027',
        utm_source:q.get('utm_source')||'',utm_medium:q.get('utm_medium')||'',utm_campaign:q.get('utm_campaign')||'',utm_content:q.get('utm_content')||''};
      var ctl=('AbortController' in window)?new AbortController():null, timer=setTimeout(function(){ if(ctl) ctl.abort(); },15000);
      fetch('/api/launchlist',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:ctl?ctl.signal:undefined})
        .then(function(r){ return r.json().catch(function(){return {};}).then(function(j){ if(!r.ok||!j.ok) throw new Error(j.error||'We couldn\u2019t add you just now. Please try again.'); }); })
        .then(function(){
          ok=true; if(btn){btn.textContent='Check your inbox';}
          say(form.getAttribute('data-msg')||'Almost there. Check your inbox and click the link to confirm your place on the 52 Weekends launch list.');
          if(typeof gtag==='function'){ gtag('event','sign_up',{method:'52weekends_'+src}); gtag('event','generate_lead',{method:'52weekends_'+src}); }
        })
        .catch(function(err){
          var t=(err&&err.name==='AbortError')?'This is taking too long. Please check your connection and try again.':(err&&err.message&&err.message!=='Failed to fetch'?err.message:'We couldn\u2019t reach the server. Please check your connection and try again.');
          say(t,true); if(btn){btn.disabled=false;btn.textContent=label||'Try again';}
          if(typeof gtag==='function') gtag('event','sign_up_error',{method:'52weekends_'+src});
        })
        .then(function(){ clearTimeout(timer); busy=false; });
    });
  });
})();
