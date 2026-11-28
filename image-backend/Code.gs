// Deploy as a web app, execute as owner. Set script properties before deployment.
function doPost(e) {
 const p=PropertiesService.getScriptProperties();
 const reply=x=>ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
 try {
 const q=JSON.parse(e.postData.contents), token=p.getProperty('ACCESS_TOKEN');
 if(!token||q.token!==token)return reply({error:'Unauthorized'});
 const word=String(q.word||'').trim().slice(0,150), meaning=String(q.meaning||'').slice(0,500);
 if(!word)return reply({error:'Missing word'});
 const folder=DriveApp.getFolderById(p.getProperty('IMAGE_FOLDER_ID'));
 const hash=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,word.toLowerCase()+'|'+meaning).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
 const name=hash+'.png', lock=LockService.getScriptLock();
 if(!lock.tryLock(1000))return reply({error:'Busy; retry later'});
 try {
 const files=folder.getFilesByName(name), existing=files.hasNext()?files.next():null;
 if(existing&&!q.regenerate)return reply({image:Utilities.base64Encode(existing.getBlob().getBytes())});
 if(q.lookupOnly)return reply({missing:true});
 const day=Utilities.formatDate(new Date(),'UTC','yyyy-MM-dd'), countKey='COUNT_'+day, count=Number(p.getProperty(countKey)||0), limit=Number(p.getProperty('DAILY_LIMIT')||10);
 if(count>=limit)return reply({error:'Daily generation limit reached'});
 const key=p.getProperty('OPENAI_API_KEY');if(!key)return reply({error:'API key not configured'});
 p.setProperty(countKey,String(count+1));
 const res=UrlFetchApp.fetch('https://api.openai.com/v1/images/generations',{method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+key},payload:JSON.stringify({model:p.getProperty('IMAGE_MODEL')||'gpt-image-1',size:'1024x1024',quality:'low',n:1,prompt:'Create a clear, memorable educational cartoon illustration, no text or letters, depicting this English vocabulary meaning in an everyday scene. Word: '+word+'. Meaning: '+meaning}),muteHttpExceptions:true});
 if(res.getResponseCode()!==200)return reply({error:'Image API HTTP '+res.getResponseCode()});
 const b64=JSON.parse(res.getContentText()).data[0].b64_json;
 folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64),'image/png',name));if(existing)existing.setTrashed(true);
 return reply({image:b64});
 }finally{lock.releaseLock()}
 }catch(err){return reply({error:String(err.message||err)})}
}
