
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET
);

let serverVersion = Date.now().toString();

app.get('/api/dados', async (req, res) => {
    try {

        const { data: fornecedores, error: erroFornecedores } =
            await supabase
                .from('fornecedores')
                .select('*');

        if (erroFornecedores) throw erroFornecedores;

        const { data: depositos, error: erroDepositos } =
            await supabase
                .from('depositos')
                .select('*');

        if (erroDepositos) throw erroDepositos;

        const { data: agendamentos, error: erroAgendamentos } =
            await supabase
                .from('agendamentos')
                .select('*');

        if (erroAgendamentos) throw erroAgendamentos;

        const suppliers = (fornecedores || []).map(x => ({
            id: String(x.app_id || x.id),
            code: x.codigo || '',
            name: x.nome || ''
        }));

        const deposits = (depositos || []).map(x => ({
            id: String(x.app_id || x.id),
            name: x.nome || ''
        }));

        const bookings = (agendamentos || []).map(x => {

            const fornecedor = suppliers.find(s =>
                String(s.code) === String(x.codigofornecedor)
            );

            const deposito = deposits.find(d =>
                d.name === x.deposito
            );

            return {
                id: String(x.app_id || x.id),

                supplierId: fornecedor?.id || '',
                depositId: deposito?.id || '',

                supplierCode: x.codigofornecedor || '',
                supplierName: x.nomefornecedor || '',
                depositName: x.deposito || '',

                date: x.dados || '',
                requester: x.solicitante || '',
                start: x.horainicio || '',
                end: x.horafim || '',
                pallets: x.paletes || '',
                samples: x.quantidade_amostras ?? '',
                notes: x.especificamente || '',
                delayReason: x.motivoatraso || '',
                receiver: x.receptor || '',
                status: x.status || 'Agendado',
                received: x.status === 'Recebido',
                receivedAt: x.datarecebimento || '',
                refusalReason: x.motivorecusa || '',
                refusedAt: x.datarecusa || null,
                createdAt: x.criado_em || ''
            };
        });

        res.json({
            suppliers,
            deposits,
            bookings,
            version: serverVersion
        });

    } catch (err) {

        console.error('Erro ao carregar dados:', err);

        res.status(500).json({
            erro: 'Falha ao carregar dados.',
            detalhe: err.message
        });

    }
});
app.put('/api/dados', async (req, res) => {
    try {
        const { suppliers, deposits, bookings } = req.body || {};

        if (
            !Array.isArray(suppliers) ||
            !Array.isArray(deposits) ||
            !Array.isArray(bookings)
        ) {
            return res.status(400).json({
                erro: 'Dados incompletos.'
            });
        }
        // Verifica se algum fornecedor foi cadastrado ou editado
const { data: fornecedoresAtuais, error: erroConsulta } =
    await supabase
        .from('fornecedores')
        .select('app_id, codigo, nome');

if (erroConsulta) throw erroConsulta;

const fornecedoresAlterados = suppliers.some(s => {
    const atual = fornecedoresAtuais.find(
        f => String(f.app_id) === String(s.id)
    );

    return !atual ||
        String(atual.codigo || '') !== String(s.code || '') ||
        String(atual.nome || '') !== String(s.name || '');
});

// Também identifica exclusões
const fornecedoresExcluidos = fornecedoresAtuais.some(f =>
    !suppliers.some(s => String(s.id) === String(f.app_id))
);
// Consulta os depósitos existentes no Supabase
const { data: depositosAtuais, error: erroDepositos } =
    await supabase
        .from('depositos')
        .select('app_id, nome');

if (erroDepositos) throw erroDepositos;

// Identifica depósitos novos ou alterados
const depositosAlterados = deposits.some(d => {
    const atual = depositosAtuais.find(
        x => String(x.app_id) === String(d.id)
    );

    return !atual ||
        String(atual.nome || '') !== String(d.name || '');
});

// Identifica depósitos removidos
const depositosExcluidos = depositosAtuais.some(d =>
    !deposits.some(x =>
        String(x.id) === String(d.app_id)
    )
);
if (fornecedoresAlterados || fornecedoresExcluidos) {
    const senhaInformada = req.headers['x-fornecedores-senha'];

    if (
        !process.env.FORNECEDORES_SENHA ||
        senhaInformada !== process.env.FORNECEDORES_SENHA
    ) {
        return res.status(403).json({
            erro: 'Senha de fornecedores incorreta ou não informada.'
        });
    }
}

        const salvar = async (tabela, registros) => {
            if (!registros.length) return;

            const { error } = await supabase
                .from(tabela)
                .upsert(registros, {
                    onConflict: 'app_id'
                });

            if (error) throw error;
        };

        const fornecedores = suppliers.map(s => ({
            app_id: String(s.id),
            codigo: s.code || '',
            nome: s.name || ''
        }));

        const depositos = deposits.map(d => ({
            app_id: String(d.id),
            nome: d.name || ''
        }));

        const agendamentos = bookings.map(b => {
            const fornecedor = suppliers.find(
                s => String(s.id) === String(b.supplierId)
            );

            const deposito = deposits.find(
                d => String(d.id) === String(b.depositId)
            );

            return {
                app_id: String(b.id),
                codigofornecedor:
                    fornecedor?.code || b.supplierCode || '',
                nomefornecedor:
                    fornecedor?.name || b.supplierName || '',
                deposito:
                    deposito?.name || b.depositName || '',
                dados: b.date || '',
                solicitante: b.requester || '',
                horainicio: b.start || '',
                horafim: b.end || '',
                paletes: b.pallets || '',
                quantidade_amostras: b.samples === '' || b.samples == null
                ? null
                : Number(b.samples),
                especificamente: b.notes || '',
                motivoatraso: b.delayReason || '',
                receptor: b.receiver || '',
                status: ['Agendado', 'Recebido', 'Recusado'].includes(b.status)
                ? b.status
                : (b.received ? 'Recebido' : 'Agendado'),
                datarecebimento: b.receivedAt || '',
                motivorecusa: b.refusalReason || '',
                datarecusa: b.refusedAt || null
            };
        });

        await salvar('fornecedores', fornecedores);
        await salvar('depositos', depositos);
        await salvar('agendamentos', agendamentos);
        
        serverVersion = Date.now().toString();

        res.json({
            sucesso: true,
            version: serverVersion
        });

    } catch (err) {
        console.error('Erro ao salvar:', err);

        res.status(500).json({
            erro: 'Falha ao salvar no Supabase.',
            detalhe: err.message
        });
    }
});

// Excluir um agendamento específico
app.delete('/api/agendamentos/:id', async (req, res) => {
    try {
        const id = String(req.params.id);

        const { data, error } = await supabase
            .from('agendamentos')
            .delete()
            .eq('app_id', id)
            .select('app_id');

        if (error) throw error;

        if (!data || data.length === 0) {
            return res.status(404).json({
                erro: 'Agendamento não encontrado.'
            });
        }

        serverVersion = Date.now().toString();

        res.json({
            sucesso: true,
            version: serverVersion
        });

    } catch (err) {
        console.error('Erro ao excluir agendamento:', err);

        res.status(500).json({
            erro: 'Falha ao excluir agendamento.',
            detalhe: err.message
        });
    }
});

app.delete('/api/fornecedores/:id', async (req, res) => {
    try {
        const senha = req.headers['x-fornecedores-senha'];

        if (
            !process.env.FORNECEDORES_SENHA ||
            senha !== process.env.FORNECEDORES_SENHA
        ) {
            return res.status(403).json({
                erro: 'Senha incorreta ou não informada.'
            });
        }

        const id = String(req.params.id);

        // Localiza o fornecedor
        const { data: fornecedor, error: erroFornecedor } =
            await supabase
                .from('fornecedores')
                .select('app_id, codigo')
                .eq('app_id', id)
                .maybeSingle();

        if (erroFornecedor) throw erroFornecedor;

        if (!fornecedor) {
            return res.status(404).json({
                erro: 'Fornecedor não encontrado.'
            });
        }

        // Verifica agendamentos vinculados pelo código
        const { count, error: erroAgendamentos } =
            await supabase
                .from('agendamentos')
                .select('id', { count: 'exact', head: true })
                .eq('codigofornecedor', fornecedor.codigo);

        if (erroAgendamentos) throw erroAgendamentos;

        if (count > 0) {
            return res.status(409).json({
                erro: 'Este fornecedor possui agendamentos e não pode ser excluído.'
            });
        }

        // Exclui somente o fornecedor solicitado
        const { data: excluidos, error: erroExclusao } =
            await supabase
                .from('fornecedores')
                .delete()
                .eq('app_id', id)
                .select('app_id');

        if (erroExclusao) throw erroExclusao;

        if (!excluidos || excluidos.length === 0) {
            return res.status(404).json({
                erro: 'Fornecedor não encontrado para exclusão.'
            });
        }

        res.json({
            sucesso: true
        });

    } catch (err) {
        console.error('Erro ao excluir fornecedor:', err);

        res.status(500).json({
            erro: 'Falha ao excluir fornecedor.',
            detalhe: err.message
        });
    }
});
app.get('/', (req, res) => {

    res.sendFile(
        __dirname + '/Agenda de Fornecedores (3) - rede.html'
    );

});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

    console.log(
        'Servidor iniciado na porta ' + PORT
    );

});

