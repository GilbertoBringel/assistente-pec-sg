(function (root) {
  function limparTexto(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
  }

  function apenasDigitos(str) {
    return String(str || '').replace(/\D+/g, '');
  }

  function dataBrParaIso(str) {
    const m = String(str || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!m) return '';
    return `${m[3]}-${m[2]}-${m[1]}`;
  }

  function subtrairDiasIso(isoDate, dias) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    dt.setUTCDate(dt.getUTCDate() - dias);
    return dt.toISOString().slice(0, 10);
  }

  function normalizarRaca(valor) {
    const v = limparTexto(valor).toLowerCase();
    if (!v) return '';
    if (v.includes('branc')) return 'Branca';
    if (v.includes('pret') || v.includes('negr')) return 'Preta';
    if (v.includes('pard')) return 'Parda';
    if (v.includes('amarel')) return 'Amarela';
    if (v.includes('indig') || v.includes('indíg')) return 'Indígena';
    if (v.includes('ignor') || v.includes('nao inform') || v.includes('não inform') || v.includes('sem inform')) return 'Ignorado';
    return '';
  }

  function normalizarSexo(valor) {
    const v = limparTexto(valor).replace(/[:*]/g, '').trim().toLowerCase();
    if (!v) return '';
    if (v === 'f' || v === 'fem' || v === 'fem.' || v === 'feminino' || v.includes('feminino')) return 'Feminino';
    if (v === 'm' || v === 'masc' || v === 'masc.' || v === 'masculino' || v.includes('masculino')) return 'Masculino';
    if (v === 'i' || v === 'ign' || v.includes('ignor') || v.includes('indeterminado')) return 'Ignorado';
    return '';
  }

  const MAPA_ROTULOS = [
    { chaves: ['paciente', 'nome completo', 'nome do paciente', 'nome'], campo: 'nome' },
    { chaves: ['prontuário', 'prontuario'], campo: 'prontuario' },
    { chaves: ['boletim de atendimento', 'boletim', 'bae', 'be'], campo: 'be' },
    { chaves: ['data de nascimento', 'nascimento'], campo: 'nascimento' },
    { chaves: ['sexo', 'gênero', 'genero'], campo: 'sexo' },
    { chaves: ['raça/cor', 'raca/cor', 'raça / cor', 'raca / cor', 'raça', 'raca', 'cor'], campo: 'raca' },
    { chaves: ['escolaridade', 'grau de instrução', 'instrução'], campo: 'escolaridade' },
    { chaves: ['cpf'], campo: 'cpf' },
    { chaves: ['cns', 'cartão sus', 'cartao sus', 'cartão nacional de saúde'], campo: 'cns' },
    { chaves: ['nome da mãe', 'nome da mae', 'mãe', 'mae'], campo: 'mae' },
    { chaves: ['ddd'], campo: 'ddd' },
    { chaves: ['telefone de contato', 'telefone celular', 'telefone residencial', 'telefone', 'celular', 'contato', 'fone'], campo: 'telefone' },
    { chaves: ['cep'], campo: 'cep' },
    { chaves: ['município', 'municipio', 'cidade'], campo: 'municipio' },
    { chaves: ['uf', 'estado'], campo: 'uf' },
    { chaves: ['logradouro', 'endereço', 'endereco', 'rua'], campo: 'logradouro' },
    { chaves: ['número', 'numero', 'nº'], campo: 'numero' },
    { chaves: ['bairro'], campo: 'bairro' },
    { chaves: ['complemento'], campo: 'complemento' },
    { chaves: ['data/hora entrada', 'data de entrada', 'data entrada'], campo: 'dataEntrada' },
    { chaves: ['profissional'], campo: 'profissional' },
    { chaves: ['nº cons. regional', 'conselho regional', 'crm', 'coren'], campo: 'conselho' },
    { chaves: ['situação', 'situacao'], campo: 'situacao' }
  ];

  function identificarCampo(rotulo) {
    const norm = limparTexto(rotulo).replace(/[:*]/g, '').trim().toLowerCase();
    if (!norm) return null;
    for (const item of MAPA_ROTULOS) {
      if (item.chaves.some((c) => norm === c || norm.startsWith(c + ' ') || norm.startsWith(c + '/'))) {
        return item.campo;
      }
    }
    return null;
  }

  function separarEnderecoNumero(dados) {
    if (dados.logradouro && !dados.numero && dados.logradouro.includes(',')) {
      const partes = dados.logradouro.split(',');
      const possivelNum = limparTexto(partes[partes.length - 1]);
      if (/^\d+[a-zA-Z0-9\-\/]*$/.test(possivelNum)) {
        dados.numero = possivelNum;
        dados.logradouro = limparTexto(partes.slice(0, -1).join(','));
      }
    }
  }

  function interpretarAnamnese(textoAnamnese, dataReferenciaIso) {
    const info = {
      sintomas: [],
      temComorbidade: '',
      comorbidadesLista: '',
      inicioSintomas: '',
      realizouTeste: '',
      tipoTeste: ''
    };
    if (!textoAnamnese) return info;

    const linhas = textoAnamnese.split(/\r?\n/).map(limparTexto).filter(Boolean);
    const linhaHma = linhas.find((l) => /^hma\s*:/i.test(l)) || textoAnamnese;
    const linhaHpp = linhas.find((l) => /^hpp\s*:/i.test(l)) || '';

    const partePositiva = linhaHma.split(/\bnega\b/i)[0] || '';

    const DICIONARIO_SINTOMAS = [
      { regex: /\bfebre\b/i, nome: 'Febre' },
      { regex: /\btosse\b/i, nome: 'Tosse' },
      { regex: /\bdor de garganta\b|\bodinofagia\b/i, nome: 'Dor de garganta' },
      { regex: /\bdispneia\b|\bfalta de ar\b|\bdesconforto respirat/i, nome: 'Dispneia' },
      { regex: /\bcefaleia\b|\bdor de cabe[cç]a\b/i, nome: 'Cefaleia' },
      { regex: /\bmialgia\b|\bdor no corpo\b|\bdores no corpo\b/i, nome: 'Mialgia' },
      { regex: /\bcoriza\b|\bcongest[aã]o nasal\b|\bobstru[cç][aã]o nasal\b/i, nome: 'Coriza' },
      { regex: /\bfadiga\b|\bastenia\b|\bcansa[cç]o\b|\bprostra[cç][aã]o\b/i, nome: 'Fadiga' },
      { regex: /\bdiarreia\b/i, nome: 'Diarreia' },
      { regex: /\bn[aá]usea\b|\bv[oô]mito/i, nome: 'Náuseas/Vômitos' },
      { regex: /\banosmia\b|\bperda de olfato\b/i, nome: 'Distúrbios olfativos' },
      { regex: /\bageusia\b|\bperda de paladar\b/i, nome: 'Distúrbios gustativos' }
    ];

    DICIONARIO_SINTOMAS.forEach((s) => {
      if (s.regex.test(partePositiva) && !info.sintomas.includes(s.nome)) {
        info.sintomas.push(s.nome);
      }
    });

    if (dataReferenciaIso) {
      const mDias = linhaHma.match(/\bh[aá]\s+(\d+)\s+dia/i);
      if (mDias) {
        info.inicioSintomas = subtrairDiasIso(dataReferenciaIso, Number(mDias[1]));
      } else if (/\bontem\b/i.test(linhaHma)) {
        info.inicioSintomas = subtrairDiasIso(dataReferenciaIso, 1);
      } else if (/\bhoje\b/i.test(linhaHma)) {
        info.inicioSintomas = dataReferenciaIso;
      }
    }

    if (/nega\s+comorbidade/i.test(linhaHpp) || /sem\s+comorbidade/i.test(linhaHpp)) {
      info.temComorbidade = 'Não';
    } else if (linhaHpp && !/^hpp\s*:\s*$/i.test(linhaHpp)) {
      info.temComorbidade = 'Sim';
      info.comorbidadesLista = linhaHpp.replace(/^hpp\s*:\s*/i, '').trim();
    }

    if (/teste\s+covid|swab|ant[ií]geno|rt-?pcr/i.test(textoAnamnese)) {
      info.realizouTeste = 'Sim';
      if (/rt-?pcr/i.test(textoAnamnese)) info.tipoTeste = 'RT-PCR';
      else if (/ant[ií]geno|teste\s+r[aá]pido|swab|teste\s+covid/i.test(textoAnamnese)) info.tipoTeste = 'Teste Rápido Antígeno';
    }

    return info;
  }

  function coletarTodosContainers(raiz) {
    const lista = [raiz];
    const walker = (node) => {
      if (!node || !node.querySelectorAll) return;
      node.querySelectorAll('*').forEach((el) => {
        if (el.shadowRoot) {
          lista.push(el.shadowRoot);
          walker(el.shadowRoot);
        }
      });
    };
    walker(raiz);
    return lista;
  }

  function lerValorControle(controle) {
    if (!controle) return '';
    if (controle.tagName === 'SELECT') {
      const optSelecionada =
        controle.options[controle.selectedIndex] ||
        controle.querySelector('option[selected]') ||
        Array.from(controle.options).find((o) => o.selected);
      const txt = limparTexto(optSelecionada ? optSelecionada.textContent : '');
      const val = limparTexto(optSelecionada ? optSelecionada.value : controle.value);
      if (txt && !/^selecione|^--|^—$/i.test(txt)) return txt;
      if (val && !/^selecione|^--|^—$/i.test(val)) return val;
      return '';
    }
    if (controle.type === 'checkbox' || controle.type === 'radio') {
      if (!controle.checked && !controle.hasAttribute('checked')) return '';
      const lbl = controle.closest('label')?.textContent || controle.parentElement?.textContent || controle.value;
      return limparTexto(lbl || 'Sim');
    }
    return limparTexto(
      controle.value ||
      controle.getAttribute('value') ||
      controle.getAttribute('title') ||
      controle.textContent ||
      ''
    );
  }

  function buscarRotulosProximos(ctrl, container) {
    const candidatos = [];
    if (ctrl.id) {
      try {
        const lbl = container.querySelector(`label[for="${CSS.escape ? CSS.escape(ctrl.id) : ctrl.id}"]`);
        if (lbl) candidatos.push(lbl.textContent);
      } catch (_) {}
      // PrimeFaces usa id="form:sexo_input" ou "form:sexo_focus" enquanto o <label for="form:sexo"> não tem _input
      const baseId = ctrl.id.replace(/(_input|_focus|_label)$/i, '');
      if (baseId !== ctrl.id) {
        try {
          const lblBase = container.querySelector(`label[for="${CSS.escape ? CSS.escape(baseId) : baseId}"]`);
          if (lblBase) candidatos.push(lblBase.textContent);
        } catch (_) {}
      }
    }

    const parentLabel = ctrl.closest('label');
    if (parentLabel) candidatos.push(parentLabel.textContent);

    const td = ctrl.closest('td, th');
    if (td) {
      if (td.previousElementSibling) candidatos.push(td.previousElementSibling.textContent);
      const lblCelula = td.querySelector('label, strong, b, span');
      if (lblCelula && !lblCelula.contains(ctrl)) candidatos.push(lblCelula.textContent);
    }

    // Sobe até 4 níveis de ancestral para encontrar um <label>, <strong>, <b> ou título de coluna
    let ancestral = ctrl.parentElement;
    for (let nivel = 0; nivel < 4 && ancestral && ancestral !== container; nivel++) {
      const lbls = ancestral.querySelectorAll(':scope > label, :scope > strong, :scope > b, :scope > span:first-child, :scope > div > label');
      lbls.forEach((l) => {
        if (!l.contains(ctrl)) candidatos.push(l.textContent);
      });
      if (ancestral.previousElementSibling) {
        const prevTxt = limparTexto(ancestral.previousElementSibling.textContent);
        if (prevTxt && prevTxt.length <= 40) candidatos.push(prevTxt);
      }
      ancestral = ancestral.parentElement;
    }

    if (ctrl.getAttribute('aria-label')) candidatos.push(ctrl.getAttribute('aria-label'));
    if (ctrl.placeholder) candidatos.push(ctrl.placeholder);
    if (ctrl.name) candidatos.push(ctrl.name);
    if (ctrl.id) candidatos.push(ctrl.id);

    return candidatos;
  }

  function extrairCamposDeFormularioHtml(container) {
    const dados = {};
    if (!container) return dados;

    const controles = container.querySelectorAll(
      'input, select, textarea, .ui-selectonemenu-label, .select2-selection__rendered, .ng-value, [role="combobox"], [role="radiogroup"]'
    );
    controles.forEach((ctrl) => {
      if (ctrl.type === 'hidden' || ctrl.type === 'button' || ctrl.type === 'submit') return;
      const valor = lerValorControle(ctrl);
      if (!valor || /^selecione|^--|^—$/i.test(valor)) return;

      const candidatosRotulo = buscarRotulosProximos(ctrl, container);

      for (const rot of candidatosRotulo) {
        const campo = identificarCampo(rot);
        if (campo) {
          if (campo === 'telefone' && dados.telefone) {
            const digNovo = apenasDigitos(valor);
            const digAtual = apenasDigitos(dados.telefone);
            if (digNovo.length > digAtual.length) dados.telefone = valor;
          } else if (!dados[campo]) {
            dados[campo] = valor;
          }
          break;
        }
      }
    });

    const radiosMarcados = container.querySelectorAll('input[type="radio"]:checked, input[type="radio"][checked], [role="radio"][aria-checked="true"]');
    radiosMarcados.forEach((r) => {
      const txtOpcao = limparTexto(
        r.getAttribute('aria-label') ||
        r.closest('label')?.textContent ||
        r.parentElement?.textContent ||
        r.nextSibling?.textContent ||
        r.value
      );
      const grupo = r.closest('tr, .form-group, .field, fieldset, [role="radiogroup"], div');
      const rotulosGrupo = buscarRotulosProximos(r, container);
      if (grupo) {
        const cab = grupo.querySelector('legend, label, strong, b, th, td:first-child');
        if (cab && !cab.contains(r)) rotulosGrupo.unshift(cab.textContent);
      }
      for (const rot of rotulosGrupo) {
        const campo = identificarCampo(rot);
        if (campo && txtOpcao && !dados[campo]) {
          dados[campo] = txtOpcao;
          break;
        }
      }
    });

    return dados;
  }

  function extrairSexoExplicitamente(container) {
    if (!container) return '';

    // 1. Procura qualquer elemento cujo texto seja "Sexo", "Sexo:", "Sexo *", "Gênero"
    const todos = container.querySelectorAll('label, span, strong, b, th, td, div, p, dt, h4, h5, h6');
    for (const el of todos) {
      if (el.children.length > 1) continue;
      const txt = limparTexto(el.textContent).replace(/[:*]/g, '').trim().toLowerCase();
      if (txt === 'sexo' || txt === 'gênero' || txt === 'genero') {
        // Sobe até 3 níveis a partir do label "Sexo" e inspeciona todo o bloco do campo
        let blocoCampo = el.parentElement;
        for (let nivel = 0; nivel < 3 && blocoCampo && blocoCampo !== container; nivel++) {
          // a) Verifica controles dentro desse bloco
          const controles = blocoCampo.querySelectorAll(
            'select, input[type="text"], input:not([type]), input[type="radio"]:checked, input[type="radio"][checked], [role="radio"][aria-checked="true"], .ui-selectonemenu-label, .select2-selection__rendered, .ng-value, [role="combobox"]'
          );
          for (const c of controles) {
            const val = normalizarSexo(lerValorControle(c));
            if (val) return val;
          }
          // b) Verifica texto visível do bloco removendo a palavra "Sexo"
          const textoBloco = limparTexto(blocoCampo.innerText || blocoCampo.textContent || '')
            .replace(/^sexo[:*\s]*/i, '')
            .trim();
          // Só aceita se o texto restante for curto (não uma lista inteira de opções não selecionadas)
          if (textoBloco && textoBloco.length <= 20) {
            const valTxt = normalizarSexo(textoBloco);
            if (valTxt) return valTxt;
          }
          blocoCampo = blocoCampo.parentElement;
        }

        // c) Verifica irmão seguinte do elemento ou do seu pai
        const irmaos = [el.nextElementSibling, el.parentElement?.nextElementSibling];
        for (const irm of irmaos) {
          if (!irm) continue;
          const ctrlIrm = irm.querySelector?.('select, input, .ui-selectonemenu-label, .select2-selection__rendered');
          if (ctrlIrm) {
            const valCtrl = normalizarSexo(lerValorControle(ctrlIrm));
            if (valCtrl) return valCtrl;
          }
          const txtIrm = limparTexto(irm.innerText || irm.textContent || '');
          if (txtIrm && txtIrm.length <= 20) {
            const valIrm = normalizarSexo(txtIrm);
            if (valIrm) return valIrm;
          }
        }
      }
    }

    // 2. Procura qualquer controle cujo name, id, aria-label, ng-model ou formcontrolname contenha "sexo"
    const camposSexo = container.querySelectorAll(
      '[name*="sexo" i], [id*="sexo" i], [aria-label*="sexo" i], [formcontrolname*="sexo" i], [ng-model*="sexo" i]'
    );
    for (const c of camposSexo) {
      const val = normalizarSexo(lerValorControle(c));
      if (val) return val;
      const interno = c.querySelector?.('select, input:checked, .ui-selectonemenu-label, .select2-selection__rendered');
      if (interno) {
        const valInt = normalizarSexo(lerValorControle(interno));
        if (valInt) return valInt;
      }
    }

    // 3. Regex no texto completo (inclui "Sexo Feminino", "Sexo: Masculino", "Sexo * Feminino", "Sexo: F", "32a - Fem.")
    const texto = String(container.innerText || container.textContent || '');
    const m1 = texto.match(/Sexo[\s:*\-–—]*?(Feminino|Masculino|Ignorado|\bFem\.?\b|\bMasc\.?\b|\bF\b|\bM\b)/i);
    if (m1) return normalizarSexo(m1[1]);

    const mCabecalho = texto.match(/\b\d{1,3}\s*a(?:nos)?\s*[-–—\/]\s*(Feminino|Masculino|Fem\.?|Masc\.?|F|M)\b/i);
    if (mCabecalho) return normalizarSexo(mCabecalho[1]);

    return '';
  }

  function extrairParesDoContainer(container) {
    const dados = extrairCamposDeFormularioHtml(container);
    if (!container) return dados;

    const blocos = container.querySelectorAll('div, td, p, li, tr, span');
    blocos.forEach((el) => {
      if (el.tagName === 'TR') {
        const celulas = el.querySelectorAll('th, td');
        if (celulas.length >= 2) {
          const campo = identificarCampo(celulas[0].textContent);
          const valor = limparTexto(celulas[1].textContent);
          if (campo && valor && !dados[campo]) dados[campo] = valor;
        }
        return;
      }

      const labelEl = el.querySelector(':scope > strong, :scope > b, :scope > label, :scope > span:first-child');
      if (labelEl && el.children.length <= 3) {
        const rotulo = limparTexto(labelEl.textContent);
        const campo = identificarCampo(rotulo);
        if (campo) {
          const clone = el.cloneNode(true);
          const primeiro = clone.querySelector('strong, b, label, span:first-child');
          if (primeiro) primeiro.remove();
          const valor = limparTexto(clone.textContent);
          if (valor && !dados[campo]) dados[campo] = valor;
        }
      }
    });

    const textoCompleto = String(container.innerText || container.textContent || '');
    const linhas = textoCompleto
      .split(/\r?\n/)
      .map(limparTexto)
      .filter(Boolean);

    for (let i = 0; i < linhas.length; i++) {
      const linha = linhas[i];
      if (linha.includes(':')) {
        const idx = linha.indexOf(':');
        const rot = linha.slice(0, idx);
        const val = limparTexto(linha.slice(idx + 1));
        const campo = identificarCampo(rot);
        if (campo && val && !dados[campo]) {
          dados[campo] = val;
          continue;
        }
      }
      const campo = identificarCampo(linha);
      if (campo && !dados[campo] && i + 1 < linhas.length) {
        const prox = linhas[i + 1];
        if (!identificarCampo(prox)) {
          dados[campo] = prox;
          i++;
        }
      }
    }

    if (!dados.sexo) {
      const sexoExp = extrairSexoExplicitamente(container);
      if (sexoExp) dados.sexo = sexoExp;
    }
    if (!dados.raca) {
      const mRaca = textoCompleto.match(/(?:Ra[cç]a\s*\/?\s*Cor|Ra[cç]a|Cor)[\s:*\-]*?(Branca|Preta|Parda|Amarela|Ind[ií]gena|Ignorado|N[aã]o\s+informad[ao])/i);
      if (mRaca) dados.raca = mRaca[1];
    }
    if (!dados.telefone) {
      const mTel = textoCompleto.match(/(?:Telefone(?:\s+de\s+Contato)?|Celular|Contato|Fone)[\s:*\-]*?(\(?\d{2}\)?\s*\d{4,5}[\-\s]?\d{4})/i);
      if (mTel) dados.telefone = mTel[1];
    }

    return dados;
  }

  function extrairBlocoAnamnese(doc) {
    const textoTotal = String(doc.body?.innerText || doc.body?.textContent || '');
    const match = textoTotal.match(/Anamnese\s*\n([\s\S]*?)(?=\n(?:Prescri[cç][aã]o|Evolu[cç][aã]o|Exames|Receitu[aá]rio|Atestados|Procedimentos|Data\/Hora Atendimento)\b|$)/i);
    if (match && match[1]) {
      return match[1].trim();
    }
    return '';
  }

  function montarTelefoneCompleto(bruto) {
    const dddDig = apenasDigitos(bruto.ddd || '');
    let telDig = apenasDigitos(bruto.telefone || '');

    if (dddDig && telDig && !telDig.startsWith(dddDig) && telDig.length <= 9) {
      telDig = dddDig + telDig;
    }
    return telDig;
  }

  function gerarResumoDiagnosticoSexo(documentRef) {
    const pistas = [];
    const todos = documentRef.querySelectorAll('*');
    todos.forEach((el) => {
      if (el.children.length > 2) return;
      const t = limparTexto(el.textContent);
      if (/sexo|feminino|masculino/i.test(t) && t.length <= 60) {
        const htmlSnippet = el.outerHTML ? el.outerHTML.slice(0, 140) : t;
        if (!pistas.includes(htmlSnippet)) pistas.push(htmlSnippet);
      }
    });
    return pistas.slice(0, 6).join('\n');
  }

  function capturarDadosPEC(doc) {
    const documentRef = doc || document;
    const resultado = {};

    const containers = coletarTodosContainers(documentRef.body || documentRef);
    let bruto = {};

    containers.forEach((cont) => {
      const extraidos = extrairParesDoContainer(cont);
      Object.entries(extraidos).forEach(([k, v]) => {
        if (v && !bruto[k]) bruto[k] = v;
      });
      if (!bruto.sexo) {
        const sx = extrairSexoExplicitamente(cont);
        if (sx) bruto.sexo = sx;
      }
    });

    const inputsTopo = documentRef.querySelectorAll('input[type="text"], input:not([type])');
    inputsTopo.forEach((inp) => {
      const val = limparTexto(inp.value);
      if (!val) return;
      const textoPrev = limparTexto(inp.previousElementSibling?.textContent || inp.parentElement?.textContent || '');
      if (/boletim/i.test(textoPrev) && !resultado.be) resultado.be = val;
      if (/prontu[aá]rio/i.test(textoPrev) && !resultado.prontuario) resultado.prontuario = val;
      if (/^nome/i.test(textoPrev) && !resultado.nome) resultado.nome = val;
    });

    bruto = Object.assign({}, bruto, resultado);

    separarEnderecoNumero(bruto);

    if (bruto.nascimento) bruto.nascimento = dataBrParaIso(bruto.nascimento) || bruto.nascimento;
    if (bruto.dataEntrada) bruto.dataEntrada = dataBrParaIso(bruto.dataEntrada) || bruto.dataEntrada;
    if (bruto.sexo) bruto.sexo = normalizarSexo(bruto.sexo) || bruto.sexo;
    if (bruto.raca) bruto.raca = normalizarRaca(bruto.raca) || bruto.raca;
    if (bruto.cpf) bruto.cpf = apenasDigitos(bruto.cpf);
    if (bruto.cns) bruto.cns = apenasDigitos(bruto.cns);
    if (bruto.cep) bruto.cep = apenasDigitos(bruto.cep);

    const telefoneCompleto = montarTelefoneCompleto(bruto);
    if (telefoneCompleto) bruto.telefone = telefoneCompleto;
    delete bruto.ddd;

    const textoAnamnese = extrairBlocoAnamnese(documentRef);
    if (textoAnamnese) {
      bruto.anamneseTexto = textoAnamnese;
      const clinico = interpretarAnamnese(textoAnamnese, bruto.dataEntrada);
      if (clinico.sintomas.length > 0) bruto.sintomas = clinico.sintomas.join(', ');
      if (clinico.temComorbidade) bruto.temComorbidade = clinico.temComorbidade;
      if (clinico.comorbidadesLista) bruto.comorbidadesLista = clinico.comorbidadesLista;
      if (clinico.inicioSintomas) bruto.inicioSintomas = clinico.inicioSintomas;
      if (clinico.realizouTeste) bruto.realizouTeste = clinico.realizouTeste;
      if (clinico.tipoTeste) bruto.tipoTeste = clinico.tipoTeste;
    }

    return {
      encontrouSecaoRelevante: Object.keys(bruto).length > 0,
      dados: bruto,
      diagnosticoSexo: gerarResumoDiagnosticoSexo(documentRef)
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { capturarDadosPEC, interpretarAnamnese, dataBrParaIso, normalizarSexo, normalizarRaca };
  } else {
    root.LeitorPEC = { capturarDadosPEC };
  }
})(typeof window !== 'undefined' ? window : globalThis);
