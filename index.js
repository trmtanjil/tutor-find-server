const express = require('express')
const app = express()
const cors = require('cors')
require('dotenv').config()

const admin = require("firebase-admin");

const decoded = Buffer.from(process.env.FB_SERVICE_KEY, 'base64').toString('utf8');
const serviceAccount = JSON.parse(decoded);


const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const port =process.env.PORT || 5000;

app.use(cors())
app.use(express.json())




const uri = `mongodb+srv://${process.env.TUTOR_USER}:${process.env.TUTOR_PASS}@trmcamp0.7libfgs.mongodb.net/?retryWrites=true&w=majority&appName=trmcamp0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});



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

async function run() {
  try {
    const database = client.db('tutorHub')
    const tutorCollection = database.collection('tutor')
    const bokedCollection = database.collection('order')
    const loggedInCollection = database.collection('loggedInUsers');

    // Connect the client to the server	(optional starting in v4.7)

   app.get('/tutor', async (req, res) => {
  const { search } = req.query;

  let query = {};

  if (search) {
    query = {
      $or: [
        
        { description: { $regex: search, $options: "i" } },
        { price: { $regex: search, $options: "i" } },
        { language: { $regex: search, $options: "i" } }
      ]
    };
  }

  const tutors = await tutorCollection.find(query).toArray();
  res.send(tutors);
});


    //tutor count 
app.get('/tutor/count', async (req, res) => {
  const count = await tutorCollection.estimatedDocumentCount(); 
  res.send({ count });
});

 //get language varifid 
 app.get('/tutor/bylanguage', async (req, res) => {
  const { language, search } = req.query;

  if (!language) {
    return res.send([]);
  }

  const query = {
    language: { $regex: new RegExp(language, 'i') }
  };

  if (search) {
    query.$or = [
      { language: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { price: { $regex: search, $options: "i" } }
    ];
  }

  const result = await tutorCollection.find(query).toArray();
  res.send(result);
});



//get single tutor
app.get('/tutor/:id', async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await tutorCollection.findOne(query);
  res.send(result);
}); 
//get email base tutor 
app.get('/mytutor/:email',async(req,res)=>{
  const email = req.params.email
  const filter = {email}
  const result = await tutorCollection.find(filter).toArray()
  res.send(result)
})
  //get all orders by customer email
  app.get('/my-boked/:email',varifyfirebasetoken, async (req, res) => {
    const email = req.params.email;

    if(email !== req.decoded.email){
      return res.status(403).message({message: 'forbidden access'})
    }

    const filter = { customarEmail: email };
  
    try {
      const allboked = await bokedCollection.find(filter).toArray();
  
      for (const boked of allboked) {
        const bodedId = boked.tutorId;
  
        //  Check if the ID is valid ObjectId
        if (!ObjectId.isValid(bodedId)) {
          console.log('Invalid ObjectId:', bodedId);
          continue;
        }
  
        const fulltutorData = await tutorCollection.findOne({
          _id: new ObjectId(bodedId),
        });
  
        // Check if tutor exists
        if (!fulltutorData) {
          // console.log('No tutor found with ID:', bodedId);
          continue;
        }
  
        //  Safely attach data
        boked.image = fulltutorData.image;
        boked.price = fulltutorData.price;
        boked.language = fulltutorData.language;
        boked.likedBy = fulltutorData.likedBy;
        boked.username = fulltutorData.username;
        boked.email = fulltutorData.email;
      }
  
      res.send(allboked);
    } catch (err) {
      console.error('Error in /my-boked/:email route:', err.message);
      res.status(500).send({ error: 'Internal Server Error' });
    }
  });

  //handle reveiw togle
  app.patch('/like/:tutorId', async(req,res)=>{
    const id = req.params.tutorId;
    const email = req.body.email;
    const filter = {_id: new ObjectId(id)}
    const tutor = await tutorCollection.findOne(filter)

    const alreadyliked = tutor?.likedBy.includes(email)
    console.log('ager ',alreadyliked);
    const updatedoc = alreadyliked
    ?{
      $pull:{
        likedBy:email
      },
    }
    :{
      $addToSet:{
        likedBy:email
      },
    }
    await tutorCollection.updateOne(filter, updatedoc)
    res.send({liked: !alreadyliked})
    console.log('porer',!alreadyliked);
  })

      //data update

      app.put('/tutor/:id',async(req,res)=>{
        const {id} =req.params;
        const { price, description, image, language } = req.body;
        const query ={_id: new ObjectId(id)};

        const updateData={
          $set:{
            description,
            price,
            image,
            language
          }
        }
        const result =await tutorCollection.updateOne(query ,updateData)
        res.send(result)
      })

         //server handle delete 
         app.delete('/tutor/:id', async(req,res)=>{
          const id =req.params.id;
          const query = {_id: new ObjectId(id)}
          const result = await tutorCollection.deleteOne(query)
          res.send(result)

        })


//handle boked language course 
app.post('/place-boked/:tutorId', async(req,res)=>{
  const id = req.params.tutorId;
  const bokedData = req.body
  const result = await bokedCollection.insertOne(bokedData)
  res.status(201).send(result)
})
 
//all user count 
app.post('/loggedInUsers', async (req, res) => {
  const { email, displayName, photoURL } = req.body;

  if (!email) {
    return res.status(400).send({ error: 'Email is required' });
  }

  const alreadyLogged = await loggedInCollection.findOne({ email });

  if (!alreadyLogged) {
    await loggedInCollection.insertOne({
      email,
      displayName,
      photoURL,
      loginTime: new Date()
    });
  }

  res.send({ message: 'User login saved' });
});

app.get('/loggedInUsers/count', async (req, res) => {
  const count = await loggedInCollection.countDocuments();
  res.send({ count });
});


       // server data add 
    app.post('/tutor',async(req,res)=>{
         const newtutor = req.body
         const result = await tutorCollection.insertOne(newtutor);
         res.send(result)
        })



    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

 
 


app.get('/', (req, res) => {
  res.send('tutor cocking !')
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})
