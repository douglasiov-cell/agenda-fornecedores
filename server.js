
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

        const {
    data: fornecedores,
    error: erroFornecedores
} = await supabase
    .from('fornecedores')
    .select('*');

console.log('FORNECEDORES:', fornecedores);
console.log('ERRO FORNECEDORES:', erroFornecedores);

        const {
    data: depositos,
    error: erroDepositos
} = await supabase
    .from('depositos')
    .select('*');

console.log('DEPOSITOS:', depositos);
console.log('ERRO DEPOSITOS:', erroDepositos);

        const {
    data: agendamentos,
    error: erroAgendamentos
} = await supabase
    .from('agendamentos')
    .select('*');

console.log('AGENDAMENTOS:', agendamentos);
console.log('ERRO AGENDAMENTOS:', erroAgendamentos);

        const suppliers = (fornecedores || []).map(x => ({
            id: String(x.id),
            code: x.codigo || '',
            name: x.nome || ''
        }));

        const deposits = (depositos || []).map(x => ({
            id: String(x.id),
            name: x.nome || ''
        }));

        const bookings = (agendamentos || []).map(x => ({
            id: String(x.id),
            supplierCode: x.codigofornecedor || '',
            supplierName: x.nomefornecedor || '',
            depositName: x.deposito || '',
            date: x.dados || '',
            requester: x.solicitante || '',
            start: x.horainicio || '',
            end: x.horafim || '',
            pallets: x.paletes || '',
            notes: x.especificamente || '',
            delayReason: x.motivoatraso || '',
            receiver: x.receptor || '',
            received: x.status === 'Recebido',
            receivedAt: x.datarecebimento || '',
            createdAt: x.criado_em || ''
        }));

        res.json({
            suppliers,
            deposits,
            bookings,
            version: serverVersion
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            erro: err.message
        });

    }

});

app.put('/api/dados', async (req, res) => {

    try {

        const {
            suppliers = [],
            deposits = [],
            bookings = []
        } = req.body;
        console.log('BOOKINGS LENGTH:', bookings.length);
        console.log('SUPPLIERS RECEBIDOS:', JSON.stringify(suppliers));
        console.log('DEPOSITS RECEBIDOS:', JSON.stringify(deposits));
        console.log('BOOKINGS RECEBIDOS:', JSON.stringify(bookings));
        await supabase
            .from('fornecedores')
            .delete()
            .neq('id', 0);

        await supabase
            .from('depositos')
            .delete()
            .neq('id', 0);

        await supabase
            .from('agendamentos')
            .delete()
            .neq('id', 0);

        if (suppliers.length) {

           const resultadoFornecedores =

await supabase
  .from('fornecedores')
  .insert(
    suppliers.map(x => ({
      codigo: x.code || '',
      nome: x.name || ''
    }))
  );

console.log(
  'INSERT FORNECEDORES:',
  JSON.stringify(resultadoFornecedores, null, 2)
);
            console.log(
  'INSERT FORNECEDORES:',
  JSON.stringify(resultadoFornecedores, null, 2)
);

console.log(
  'INSERT FORNECEDORES:',
  JSON.stringify(resultadoFornecedores, null, 2)
);

        }

        if (deposits.length) {

            await supabase
                .from('depositos')
                .insert(
                    deposits.map(x => ({
                        nome: x.name
                    }))
                );

        }

         if (bookings.length) {

    console.log(
        'BOOKINGS PARA INSERT:',
        JSON.stringify(bookings, null, 2)
    );

    const resultadoAgendamentos = await supabase
        .from('agendamentos')
        .insert(
            bookings.map(x => {

                const fornecedor = suppliers.find(
                    s => String(s.id) === String(x.supplierId)
                );

                const depositoSelecionado = deposits.find(
                    d => String(d.id) === String(x.depositId)
                );

                return {
                    codigofornecedor:
                        fornecedor?.code || x.supplierCode || '',

                    nomefornecedor:
                        fornecedor?.name || x.supplierName || '',

                    deposito:
                        depositoSelecionado?.name || x.depositName || '',

                    dados: x.date || '',
                    solicitante: x.requester || '',
                    horainicio: x.start || '',
                    horafim: x.end || '',
                    paletes: x.pallets || '',
                    especificamente: x.notes || '',
                    motivoatraso: x.delayReason || '',
                    receptor: x.receiver || '',
                    status: x.received ? 'Recebido' : 'Agendado',
                    datarecebimento: x.receivedAt || ''
                };
            })
        );
    
    console.log(
        'INSERT AGENDAMENTOS:',
        JSON.stringify(resultadoAgendamentos, null, 2)
    );

    if (resultadoAgendamentos.error) {
        throw resultadoAgendamentos.error;
    }
 }

        serverVersion = Date.now().toString();

        res.json({
            sucesso: true,
            version: serverVersion
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            erro: err.message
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

