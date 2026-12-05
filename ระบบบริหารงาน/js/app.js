// =====================================================================
// START
// =====================================================================
if(budgetModeEnabled()){
  const login=document.getElementById('budget-google-login');
  const signOut=document.getElementById('budget-sign-out');
  const status=document.getElementById('budgetLoginStatus');
  signOut.hidden=false;
  login.addEventListener('click',async()=>{
    login.disabled=true;
    try{
      const callback=new URL('./',location.href);
      await SchoolAuth.signInWithGoogle({redirectTo:callback.href});
    }catch(error){
      status.textContent=error.message;
      login.disabled=false;
    }
  });
  signOut.addEventListener('click',async()=>{
    signOut.disabled=true;
    await SchoolAuth.signOut();
    location.reload();
  });
}
init();
