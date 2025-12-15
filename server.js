require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const XLSX = require('xlsx');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = 3000;

// Configuración Supabase
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('Error: Faltan las variables de entorno SUPABASE_URL y SUPABASE_KEY');
    // No detenemos el proceso abruptamente para permitir depuración, pero la conexión fallará.
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

app.use(cors());
app.use(bodyParser.json());

// Servir archivos estáticos correctamente (importante para Vercel)
app.use(express.static(path.join(__dirname, 'public')));

// Ruta explícita para la raíz
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// --- Rutas ---

// Búsqueda de Apoderados (Solo los no completados)
app.get('/api/search', async (req, res) => {
    const query = req.query.q ? req.query.q.toLowerCase() : '';
    if (!query || query.length < 2) return res.json([]);

    try {
        const { data, error } = await supabase
            .from('apoderados')
            .select('id, NOMBRE_APODERADO')
            .eq('completed', false)
            .ilike('NOMBRE_APODERADO', `%${query}%`);

        if (error) throw error;

        // Mapeo simple
        const results = data.map(r => ({
            id: r.id,
            nombre: r.NOMBRE_APODERADO
        }));

        res.json(results);
    } catch (err) {
        console.error('Error buscar:', err);
        res.status(500).json({ error: 'Error interno' });
    }
});

// Obtener datos de un apoderado por ID
app.get('/api/apoderado/:id', async (req, res) => {
    const id = parseInt(req.params.id);

    try {
        const { data, error } = await supabase
            .from('apoderados')
            .select('*')
            .eq('id', id)
            .single();

        if (error || !data) {
            return res.status(404).json({ error: 'Apoderado no encontrado' });
        }

        if (data.completed) {
            return res.status(404).json({ error: 'Apoderado ya completado' });
        }

        res.json(data);
    } catch (err) {
        console.error('Error get:', err);
        res.status(500).json({ error: 'Error interno' });
    }
});

// Guardar datos completados
app.post('/api/apoderado/:id', async (req, res) => {
    const id = parseInt(req.params.id);
    const updates = req.body; // { RUT_ALUMNO, RUT_APODERADO, TELEFONO_APODERADO }

    try {
        const { error } = await supabase
            .from('apoderados')
            .update({
                ...updates,
                completed: true,
                timestamp: new Date().toISOString()
            })
            .eq('id', id);

        if (error) throw error;

        res.json({ success: true, message: 'Datos guardados correctamente' });
    } catch (err) {
        console.error('Error update:', err);
        res.status(500).json({ error: 'Error guardando datos' });
    }
});

// Admin: Obtener todos los datos (para visualizar en tabla)
app.get('/api/admin/data', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('apoderados')
            .select('*')
            .order('id', { ascending: true });

        if (error) throw error;
        res.json(data);
    } catch (err) {
        console.error('Error admin data:', err);
        res.status(500).json({ error: 'Error obteniendo datos' });
    }
});

// Admin: Descargar Excel actualizado
app.get('/api/admin/download', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('apoderados')
            .select('*')
            .order('id', { ascending: true });

        if (error) throw error;

        // Convertir a hoja de cálculo
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Datos Completos");

        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Disposition', 'attachment; filename="datos_actualizados.xlsx"');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(buffer);
    } catch (err) {
        console.error('Error descarga:', err);
        res.status(500).send('Error generando archivo');
    }
});

app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});

