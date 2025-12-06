const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const WebSocket = require('ws');
const http = require('http');

const app = express();
const PORT = 8000;

// ===== CORS MÁXIMO (desenvolvimento) =====
app.use(cors({
  origin: true,  // Aceita qualquer origem
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true,
  optionsSuccessStatus: 200
}));

// Handle OPTIONS preflight
app.options('*', cors());

app.use(express.json());

// Storage
const jobs = new Map();
const leads = [];

// ===== ROTAS =====

app.get('/', (req, res) => {
  res.json({ 
    status: 'online', 
    message: 'Lead Collector API v1.0',
    timestamp: new Date().toISOString()
  });
});

app.post('/api/collect/start', (req, res) => {
  console.log('📥 Recebendo requisição /api/collect/start');
  console.log('Body:', JSON.stringify(req.body, null, 2));
  
  const { terms, location, sources } = req.body;
  
  if (!terms || !location || !sources) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  
  const jobId = uuidv4();
  jobs.set(jobId, {
    id: jobId,
    status: 'running',
    config: { terms, location, sources },
    created_at: new Date().toISOString(),
    leads_count: 0
  });
  
  console.log(`✅ Job criado: ${jobId}`);
  console.log(`   Termos: ${terms.join(', ')}`);
  console.log(`   Local: ${location.lat}, ${location.lng} (${location.radius_km}km)`);
  console.log(`   Fontes: ${sources.join(', ')}`);
  
  res.json({ 
    job_id: jobId, 
    status: 'started',
    message: 'Collection started successfully'
  });
});

app.post('/api/collect/stop', (req, res) => {
  console.log('📥 Recebendo requisição /api/collect/stop');
  const { job_id } = req.body;
  
  if (!jobs.has(job_id)) {
    return res.status(404).json({ error: 'Job not found' });
  }
  
  const job = jobs.get(job_id);
  job.status = 'stopped';
  jobs.set(job_id, job);
  
  console.log(`⏸️  Job pausado: ${job_id}`);
  
  res.json({ 
    status: 'stopped',
    message: 'Collection stopped successfully'
  });
});

app.get('/api/leads', (req, res) => {
  console.log(`📋 Retornando ${leads.length} leads`);
  res.json(leads);
});

app.post('/api/leads', (req, res) => {
  const lead = {
    id: req.body.id || uuidv4(),
    ...req.body,
    created_at: new Date().toISOString()
  };
  
  leads.push(lead);
  console.log(`➕ Lead adicionado: ${lead.name} (${lead.source})`);
  
  res.json({ status: 'added', lead });
});

app.get('/api/stats', (req, res) => {
  const activeJobs = Array.from(jobs.values()).filter(j => j.status === 'running').length;
  
  res.json({
    total_leads: leads.length,
    active_jobs: activeJobs,
    total_jobs: jobs.size,
    last_updated: new Date().toISOString()
  });
});

// ===== WEBSOCKET =====

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

wss.on('connection', (ws, req) => {
  const jobId = req.url.split('/').pop();
  console.log(`🔌 WebSocket conectado para job: ${jobId}`);
  
  ws.on('close', () => {
    console.log(`🔌 WebSocket desconectado: ${jobId}`);
  });
  
  const interval = setInterval(() => {
    const job = jobs.get(jobId);
    
    if (!job || job.status !== 'running') {
      clearInterval(interval);
      return;
    }
    
    const sources = ['facebook', 'instagram', 'linkedin'];
    const cities = ['Joinville', 'Florianópolis', 'Blumenau', 'Itajaí'];
    const fakeLead = {
      id: uuidv4(),
      source: sources[Math.floor(Math.random() * sources.length)],
      name: `Lead Teste ${Math.floor(Math.random() * 1000)}`,
      phone: `+5547${Math.floor(Math.random() * 900000000 + 100000000)}`,
      url: 'https://example.com',
      lat: -26.3044 + (Math.random() - 0.5) * 0.1,
      lng: -48.8450 + (Math.random() - 0.5) * 0.1,
      city: cities[Math.floor(Math.random() * cities.length)],
      created_at: new Date().toISOString()
    };
    
    leads.push(fakeLead);
    job.leads_count++;
    
    ws.send(JSON.stringify({
      type: 'new_lead',
      data: fakeLead
    }));
    
    console.log(`📤 Lead enviado via WS: ${fakeLead.name}`);
  }, 5000);
});

// ===== INICIAR SERVIDOR =====

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('🚀 ========================================');
  console.log(`   Lead Collector Backend ONLINE`);
  console.log(`   HTTP: http://localhost:${PORT}`);
  console.log(`   WebSocket: ws://localhost:${PORT}/ws/jobs/{id}`);
  console.log('========================================');
  console.log('');
});
