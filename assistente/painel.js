const CAMPOS = [
  'unidade', 'dataNotificacao', 'be', 'prontuario', 'nome', 'nascimento',
  'sexo', 'raca', 'escolaridade', 'cpf', 'cns', 'telefone', 'uf', 'mae',
  'cep', 'municipio', 'logradouro', 'numero', 'bairro', 'complemento',
  'inicioSintomas', 'dataEntrada', 'sintomas', 'temComorbidade', 'comorbidadesLista',
  'realizouTeste', 'tipoTeste', 'profissional', 'conselho', 'situacao', 'anamneseTexto'
];

const URL_FORMS_DIRETO = 'https://docs.google.com/forms/d/e/1FAIpQLSevrsQxXaKrGORQt23hqfvmUnxtBhvu_D8f_AzXM8HdfDNoLg/viewform';
const ID_FORMULARIO = '1FAIpQLSevrsQxXaKrGORQt23hqfvmUnxtBhvu_D8f_AzXM8HdfDNoLg';

function hojeIsoSaoPaulo() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const get = (t) => partes.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function lerFormularioPainel() {
  const dados = {};
  CAMPOS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) dados[id] = el.value.trim();
  });
  return dados;
}

function preencherFormularioPainel(dados) {
  CAMPOS.forEach((id) => {
    const el = document.getElementById(id);
    if (el && dados[id] !== undefined && dados[id] !== '') {
      el.value = dados[id];
    }
  });
  salvarRascunho();
}

function salvarRascunho() {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    const autoEtapas = document.getElementById('auto-etapas')?.checked ?? true;
    chrome.storage.local.set({ rascunhoPEC_SG: lerFormularioPainel(), autoEtapasAtivo: autoEtapas });
  }
}

function definirStatus(id, texto, tipo) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = texto;
  el.className = 'status' + (tipo ? ' ' + tipo : '');
}

async function localizarAba(filtroUrl) {
  const [abaAtiva] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (abaAtiva?.id && filtroUrl(abaAtiva.url || '')) {
    return abaAtiva;
  }
  const abasJanela = await chrome.tabs.query({ currentWindow: true });
  const naJanela = abasJanela.find((t) => filtroUrl(t.url || ''));
  if (naJanela) return naJanela;

  const todasAbas = await chrome.tabs.query({});
  return todasAbas.find((t) => filtroUrl(t.url || '')) || null;
}

async function localizarTodasAbasPEC() {
  const todas = await chrome.tabs.query({});
  return todas.filter((t) => (t.url || '').includes('pec.ipes.tech'));
}

async function executarPreenchimentoNoForms(tabId) {
  const dados = lerFormularioPainel();
  const autoEtapas = document.getElementById('auto-etapas')?.checked ?? true;

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ rascunhoPEC_SG: dados, autoEtapasAtivo: autoEtapas });
  }

  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ['preenchedor-forms.js']
  });

  const resultados = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: (d, ativarAuto) => {
      if (ativarAuto) {
        window.PreenchedorFormsSG.ativarObservadorDeEtapas(d);
      } else {
        window.__dadosDemograficosAtivos = null;
      }
      return window.PreenchedorFormsSG.preencherEtapaAtual(d, document);
    },
    args: [dados, autoEtapas]
  });

  let totalPreenchidos = 0;
  let encontrouForms = false;
  for (const r of resultados) {
    if (r?.result) {
      totalPreenchidos += r.result.preenchidos || 0;
      if ((r.result.totalBlocos || 0) > 0) encontrouForms = true;
    }
  }
  return { totalPreenchidos, encontrouForms };
}

if (typeof chrome !== 'undefined' && chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    const autoEtapas = document.getElementById('auto-etapas')?.checked ?? true;
    if (!autoEtapas) return;
    const url = tab?.url || '';
    if (changeInfo.status === 'complete' && (url.includes(ID_FORMULARIO) || url.includes('docs.google.com/forms'))) {
      executarPreenchimentoNoForms(tabId).catch(() => {});
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const inputData = document.getElementById('dataNotificacao');
  if (inputData && !inputData.value) inputData.value = hojeIsoSaoPaulo();

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['rascunhoPEC_SG', 'autoEtapasAtivo'], (res) => {
      if (res.rascunhoPEC_SG) {
        preencherFormularioPainel(res.rascunhoPEC_SG);
      }
      if (typeof res.autoEtapasAtivo === 'boolean') {
        const chk = document.getElementById('auto-etapas');
        if (chk) chk.checked = res.autoEtapasAtivo;
      }
    });
  }

  CAMPOS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', salvarRascunho);
  });

  const chkAuto = document.getElementById('auto-etapas');
  if (chkAuto) chkAuto.addEventListener('change', salvarRascunho);

  document.getElementById('btn-limpar').addEventListener('click', () => {
    CAMPOS.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (id === 'unidade') el.value = 'UPA NOVA LIMA';
      else if (id === 'dataNotificacao') el.value = hojeIsoSaoPaulo();
      else el.value = '';
    });
    salvarRascunho();
    definirStatus('status-pec', 'Dados limpos.', '');
    definirStatus('status-forms', '', '');
    const diagEl = document.getElementById('diagnostico-pec');
    if (diagEl) diagEl.textContent = '';
  });

  document.getElementById('btn-capturar').addEventListener('click', async () => {
    try {
      const abasPec = await localizarTodasAbasPEC();
      if (abasPec.length === 0) {
        definirStatus('status-pec', 'Nenhuma aba do PEC (pec.ipes.tech) encontrada aberta.', 'erro');
        return;
      }

      const combinado = {};
      const diagSexos = [];

      for (const tab of abasPec) {
        if (!tab?.id) continue;
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id, allFrames: true },
            files: ['leitor-pec.js']
          });

          const resultados = await chrome.scripting.executeScript({
            target: { tabId: tab.id, allFrames: true },
            func: () => window.LeitorPEC.capturarDadosPEC(document)
          });

          for (const r of resultados) {
            if (r?.result?.diagnosticoSexo) {
              diagSexos.push(r.result.diagnosticoSexo);
            }
            if (!r?.result?.dados) continue;
            Object.entries(r.result.dados).forEach(([k, v]) => {
              if (v && !combinado[k]) combinado[k] = v;
            });
          }
        } catch (_) {}
      }

      const diagEl = document.getElementById('diagnostico-pec');
      if (diagEl) {
        diagEl.textContent =
          'Sexo capturado: ' + (combinado.sexo || '(vazio)') + '\n' +
          'Campos lidos: ' + JSON.stringify(combinado, null, 2) + '\n\n' +
          'Elementos com Sexo no DOM:\n' + (diagSexos.filter(Boolean).join('\n---\n') || '(nenhum encontrado)');
      }

      if (Object.keys(combinado).length === 0) {
        definirStatus('status-pec', 'Nenhum dado encontrado. Abra "Dados Demográficos" ou "Histórico do Paciente" no PEC.', 'erro');
        return;
      }

      preencherFormularioPainel(combinado);
      const qtd = Object.values(combinado).filter(Boolean).length;
      const avisoSexo = combinado.sexo ? `Sexo: ${combinado.sexo}.` : 'Sexo não encontrado nesta tela.';
      definirStatus('status-pec', `Captura concluída (${qtd} campo(s)). ${avisoSexo}`, 'ok');
    } catch (err) {
      definirStatus('status-pec', 'Erro ao ler o PEC: ' + err.message, 'erro');
    }
  });

  document.getElementById('btn-abrir-forms').addEventListener('click', async () => {
    const existente = await localizarAba((u) => u.includes(ID_FORMULARIO) || u.includes('docs.google.com/forms'));
    if (existente?.id) {
      await chrome.tabs.update(existente.id, { active: true });
      definirStatus('status-forms', 'Aba do formulário focada.', 'ok');
      return;
    }
    chrome.tabs.create({ url: URL_FORMS_DIRETO });
  });

  document.getElementById('btn-preencher').addEventListener('click', async () => {
    try {
      const tab = await localizarAba((u) =>
        u.includes(ID_FORMULARIO) || u.includes('docs.google.com/forms')
      );

      if (!tab?.id) {
        definirStatus('status-forms', 'Formulário não encontrado aberto. Clique em "Abrir Formulário Síndrome Gripal".', 'erro');
        return;
      }

      await chrome.tabs.update(tab.id, { active: true });
      const { totalPreenchidos, encontrouForms } = await executarPreenchimentoNoForms(tab.id);

      if (!encontrouForms) {
        definirStatus('status-forms', 'Aba localizada, mas as perguntas ainda não carregaram. Aguarde o carregamento e tente novamente.', 'erro');
        return;
      }

      definirStatus('status-forms', `${totalPreenchidos} campo(s) preenchido(s) nesta etapa. Ao clicar em "Próxima", as demais etapas serão preenchidas automaticamente.`, 'ok');
    } catch (err) {
      definirStatus('status-forms', 'Erro ao preencher Forms: ' + err.message, 'erro');
    }
  });
});
