window.AresReady=(async()=>{
 const base='https://www.gstatic.com/firebasejs/11.10.0/';
 const [app,a,d,c]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-database.js'),import('./firebase-config.js')]);
 if(!c.firebaseConfig.projectId)throw Error('Configura js/firebase-config.js antes de iniciar.');
 const instance=app.initializeApp(c.firebaseConfig),auth=a.getAuth(instance),db=d.getDatabase(instance);
 const scopedRef=(database,path='')=>d.ref(database,'djLatino'+(path?'/'+path:''));
 return {...a,...d,ref:scopedRef,auth,db};
})();
window.AresContent={};
window.AresContentReady=window.AresReady.then(async({db,ref,get,onValue,set})=>{window.AresSave=(key,value)=>set(ref(db,'content/'+key),value);for(const key of ['design','albums']){const r=ref(db,'content/'+key);window.AresContent[key]=(await get(r)).val();onValue(r,s=>{window.AresContent[key]=s.val();window.dispatchEvent(new Event('ares-'+key));});}});
