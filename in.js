admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
  
  
  const varifyfirebasetoken = async(req,res , next)=>{
    const authHeader = req.headers?.authorization;
  
    if(!authHeader || !authHeader.startsWith('Bearer ')){
      return res.status(401).send({message: 'unauthorized access'})
    }
    
    const token = authHeader.split(' ')[1];
  
    try{
      const decoded = await admin.auth().verifyIdToken(token);
      console.log('decoded token ', decoded);
      req.decoded = decoded
      next();
    }
    catch(error){
      return res.status(401).send({message: 'unauthorized access'})
    }
  
  
   
  }