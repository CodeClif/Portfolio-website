// Local stand-in for the public PeerJS matchmaking service. Only introductions pass through it.
const {PeerServer}=require(process.argv[2]||'peer');PeerServer({port:9100,host:'127.0.0.1',path:'/'},()=>console.log('up'))
