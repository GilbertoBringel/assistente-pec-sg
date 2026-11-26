(function (root) {
  function norm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  const REGRAS_CAMPOS = [
    { campo: 'unidade', termos: ['unidade notificadora', 'unidade de saude', 'estabelecimento', 'local de atendimento'] },
    { campo: 'dataNotificacao', termos: ['data da notificacao', 'data de notificacao'] },
    { campo: 'dataEntrada', termos: ['data do atendimento', 'data de atendimento', 'data da consulta', 'data de entrada'] },
    { campo: 'be', termos: ['boletim', 'numero do atendimento', 'numero do boletim', 'bae', 'prontuario'] },
    { campo: 'nome', termos: ['nome completo', 'nome do paciente', 'nome'] },
    { campo: 'nascimento', termos: ['data de nascimento', 'nascimento'] },
    { campo: 'sexo', termos: ['sexo'] },
    { campo: 'raca', termos: ['raca cor', 'raca', 'cor'] },
    { campo: 'escolaridade', termos: ['escolaridade'] },
    { campo: 'cpf', termos: ['cpf'] },
    { campo: 'cns', termos: ['cns', 'cartao sus', 'cartao nacional de saude'] },
    { campo: 'mae', termos: ['nome da mae', 'mae'] },
    { campo: 'telefone', termos: ['telefone', 'celular', 'contato'] },
    { campo: 'cep', termos: ['cep'] },
    { campo: 'uf', termos: ['estado de residencia', 'uf', 'estado'] },
    { campo: 'municipio', termos: ['municipio de residencia', 'municipio', 'cidade'] },
    { campo: 'logradouro', termos: ['logradouro', 'endereco'] },
    { campo: 'numero', termos: ['numero'] },
    { campo: 'bairro', termos: ['bairro'] },
    { campo: 'complemento', termos: ['complemento'] },
    { campo: 'inicioSintomas', termos: ['data do inicio dos sintomas', 'inicio dos sintomas', 'data de inicio dos sintomas', 'primeiros sintomas'] },
    { campo: 'sintomas', termos: ['sintomas', 'sinais e sintomas', 'quais sintomas'] },
    { campo: 'temComorbidade', termos: ['possui comorbidade', 'tem comorbidade', 'comorbidades', 'fatores de risco', 'doencas pre existentes', 'condicoes'] },
    { campo: 'comorbidadesLista', termos: ['quais comorbidades', 'especifique as comorbidades', 'descreva as comorbidades'] },
    { campo: 'realizouTeste', termos: ['realizou teste', 'coletou exame', 'teste solicitado', 'foi realizado teste', 'exame diagnostico'] },
    { campo: 'tipoTeste', termos: ['tipo de teste', 'qual teste', 'metodologia do teste', 'exame realizado'] },
    { campo: 'profissional', termos: ['nome do profissional', 'profissional responsavel', 'notificador', 'medico'] },
    { campo: 'conselho', termos: ['conselho', 'crm', 'coren', 'registro profissional'] },
    { campo: 'situacao', termos: ['classificacao final', 'evolucao do caso', 'desfecho', 'situacao'] }
  ];

  function resolverCampoPorTitulo(tituloPergunta) {
    const t = norm(tituloPergunta);
    if (!t) return null;
    for (const regra of REGRAS_CAMPOS) {
      if (regra.termos.some((termo) => t === termo || t.includes(termo))) {
        return regra.campo;
      }
    }
    return null;
  }

  function setNativeValue(el, valor) {
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(el, valor);
    } else {
      el.value = valor;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function preencherInputTexto(el, valor) {
    if (!el || !valor || el.value) return false;
    el.focus();
    setNativeValue(el, valor);
    el.blur();
    return true;
  }

  function acionarControleGoogleForms(el) {
    if (!el) return;
    el.scrollIntoView({ block: 'nearest' });
    el.focus();

    const opts = { bubbles: true, cancelable: true, view: window };
    if (typeof PointerEvent !== 'undefined') {
      el.dispatchEvent(new PointerEvent('pointerdown', opts));
    }
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    if (typeof PointerEvent !== 'undefined') {
      el.dispatchEvent(new PointerEvent('pointerup', opts));
    }
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.click();

    // Também tenta clicar no container label envolvente da opção caso o div role="radio" ignore click direto
    const containerUnico = encontrarContainerUnicoDaOpcao(el);
    if (containerUnico && containerUnico !== el) {
      containerUnico.click();
    }

    setTimeout(() => {
      if (el.getAttribute('aria-checked') !== 'true') {
        el.focus();
        el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', keyCode: 32, which: 32, bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', keyCode: 32, which: 32, bubbles: true }));
      }
    }, 60);
  }

  function encontrarContainerUnicoDaOpcao(op) {
    const role = op.getAttribute('role');
    if (!role) return op.closest('label') || op.parentElement;
    let atual = op.parentElement;
    let melhor = null;
    for (let nivel = 0; nivel < 6 && atual; nivel++) {
      const qtd = atual.querySelectorAll(`[role="${role}"]`).length;
      if (qtd === 1) {
        melhor = atual;
      } else if (qtd > 1) {
        break;
      }
      atual = atual.parentElement;
    }
    return melhor;
  }

  function obterRotuloOpcao(op, bloco) {
    const direto = op.getAttribute('data-value') || op.getAttribute('aria-label') || '';
    if (norm(direto)) return norm(direto);

    const labelledBy = op.getAttribute('aria-labelledby');
    if (labelledBy && bloco) {
      const partes = labelledBy.split(/\s+/).map((id) => {
        const alvo = bloco.ownerDocument.getElementById(id);
        return alvo ? alvo.textContent : '';
      });
      if (norm(partes.join(' '))) return norm(partes.join(' '));
    }

    if (norm(op.textContent)) return norm(op.textContent);

    const containerUnico = encontrarContainerUnicoDaOpcao(op);
    if (containerUnico && norm(containerUnico.textContent)) {
      return norm(containerUnico.textContent);
    }

    if (op.nextElementSibling && norm(op.nextElementSibling.textContent)) {
      return norm(op.nextElementSibling.textContent);
    }
    return '';
  }

  function correspondeOpcao(label, alvo) {
    if (!label || !alvo) return false;
    if (label === alvo) return true;
    if (alvo === 'masculino' && label.includes('feminino')) return false;
    if (alvo === 'feminino' && label.includes('masculino')) return false;
    return label.startsWith(alvo + ' ') || label.includes(alvo);
  }

  function preencherDataGoogleForms(bloco, isoDate) {
    if (!isoDate) return false;
    const inputDate = bloco.querySelector('input[type="date"]');
    if (inputDate) {
      return preencherInputTexto(inputDate, isoDate);
    }

    const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const inputsNum = bloco.querySelectorAll('input[type="text"], input[type="number"]');
      if (inputsNum.length === 3) {
        const vals = [m[3], m[2], m[1]];
        let ok = false;
        inputsNum.forEach((inp, idx) => {
          if (!inp.value) {
            setNativeValue(inp, vals[idx]);
            ok = true;
          }
        });
        return ok;
      }
      if (inputsNum.length === 1) {
        return preencherInputTexto(inputsNum[0], `${m[3]}/${m[2]}/${m[1]}`);
      }
    }
    return false;
  }

  function marcarMultiplosCheckboxes(bloco, listaCsv) {
    const itensDesejados = String(listaCsv || '')
      .split(',')
      .map((s) => norm(s))
      .filter(Boolean);
    if (itensDesejados.length === 0) return false;

    const checkboxes = bloco.querySelectorAll('[role="checkbox"]');
    if (checkboxes.length === 0) return false;

    let marcouAlgum = false;
    checkboxes.forEach((cb) => {
      const label = obterRotuloOpcao(cb, bloco);
      if (!label) return;
      const corresponde = itensDesejados.some((desejado) =>
        correspondeOpcao(label, desejado) ||
        (desejado === 'dispneia' && label.includes('falta de ar')) ||
        (desejado === 'coriza' && label.includes('congestao nasal')) ||
        (desejado === 'fadiga' && label.includes('cansaco'))
      );
      if (corresponde && cb.getAttribute('aria-checked') !== 'true') {
        acionarControleGoogleForms(cb);
        marcouAlgum = true;
      }
    });
    return marcouAlgum;
  }

  function marcarOpcaoRadioOuDropdown(bloco, valorDesejado) {
    const alvo = norm(valorDesejado);
    if (!alvo) return false;

    const jaMarcado = bloco.querySelector('[role="radio"][aria-checked="true"]');
    if (jaMarcado) return false;

    const opcoes = bloco.querySelectorAll('[role="radio"]');
    for (const op of opcoes) {
      const label = obterRotuloOpcao(op, bloco);
      if (correspondeOpcao(label, alvo)) {
        acionarControleGoogleForms(op);
        return true;
      }
    }

    const selectNativo = bloco.querySelector('select');
    if (selectNativo) {
      for (const opt of selectNativo.options) {
        const txt = norm(opt.textContent || opt.value);
        if (correspondeOpcao(txt, alvo)) {
          selectNativo.value = opt.value;
          selectNativo.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
      }
    }

    const listbox = bloco.querySelector('[role="listbox"]');
    if (listbox) {
      const selecionadoAtual = norm(listbox.textContent);
      if (correspondeOpcao(selecionadoAtual, alvo)) return false;

      acionarControleGoogleForms(listbox);
      setTimeout(() => {
        const itens = document.querySelectorAll('[role="option"]');
        for (const item of itens) {
          const txt = norm(item.getAttribute('data-value') || item.textContent);
          if (correspondeOpcao(txt, alvo)) {
            acionarControleGoogleForms(item);
            break;
          }
        }
      }, 220);
      return true;
    }

    return false;
  }

  function preencherEtapaAtual(dados, doc) {
    const documentRef = doc || document;
    const blocos = documentRef.querySelectorAll('[role="listitem"]');
    let preenchidos = 0;

    blocos.forEach((bloco) => {
      if (bloco.offsetParent === null && !doc) return;

      const heading = bloco.querySelector('[role="heading"]');
      if (!heading) return;
      const campo = resolverCampoPorTitulo(heading.textContent);
      if (!campo) return;

      const valor = dados[campo];
      if (!valor) return;

      if (campo === 'nascimento' || campo === 'dataNotificacao' || campo === 'inicioSintomas' || campo === 'dataEntrada') {
        if (preencherDataGoogleForms(bloco, valor)) preenchidos++;
        return;
      }

      if (campo === 'sintomas') {
        if (marcarMultiplosCheckboxes(bloco, valor)) preenchidos++;
        return;
      }

      if (campo === 'temComorbidade' && bloco.querySelector('[role="checkbox"]')) {
        if (valor === 'Não') {
          if (marcarMultiplosCheckboxes(bloco, 'Nenhuma, Não possui, Sem comorbidades, Não')) preenchidos++;
        } else if (dados.comorbidadesLista) {
          if (marcarMultiplosCheckboxes(bloco, dados.comorbidadesLista)) preenchidos++;
        }
        return;
      }

      const temOpcoes = bloco.querySelector('[role="radio"], [role="listbox"], select');
      if (temOpcoes) {
        if (marcarOpcaoRadioOuDropdown(bloco, valor)) {
          preenchidos++;
        }
        return;
      }

      const inputTexto = bloco.querySelector('input[type="text"], input[type="tel"], input[type="number"], textarea');
      if (inputTexto) {
        if (preencherInputTexto(inputTexto, valor)) preenchidos++;
      }
    });

    return { preenchidos, totalBlocos: blocos.length };
  }

  function ativarObservadorDeEtapas(dadosIniciais) {
    window.__dadosDemograficosAtivos = dadosIniciais;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ rascunhoPEC_SG: dadosIniciais, autoEtapasAtivo: true });
    }
    if (window.__observadorEtapasSG) return;

    let timer = null;
    const agendarPreenchimento = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (window.__dadosDemograficosAtivos) {
          preencherEtapaAtual(window.__dadosDemograficosAtivos, document);
        }
      }, 450);
    };

    window.__observadorEtapasSG = new MutationObserver(agendarPreenchimento);
    window.__observadorEtapasSG.observe(document.body, {
      childList: true,
      subtree: true
    });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[role="button"], button');
      if (btn) {
        setTimeout(agendarPreenchimento, 500);
        setTimeout(agendarPreenchimento, 1200);
      }
    }, true);
  }

  if (typeof chrome !== 'undefined' && chrome.storage?.local && typeof document !== 'undefined') {
    chrome.storage.local.get(['rascunhoPEC_SG', 'autoEtapasAtivo'], (res) => {
      if (res?.autoEtapasAtivo && res?.rascunhoPEC_SG && document.querySelectorAll('[role="listitem"]').length > 0) {
        ativarObservadorDeEtapas(res.rascunhoPEC_SG);
        setTimeout(() => preencherEtapaAtual(res.rascunhoPEC_SG, document), 500);
      }
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { preencherEtapaAtual, resolverCampoPorTitulo };
  } else {
    root.PreenchedorFormsSG = { preencherEtapaAtual, ativarObservadorDeEtapas };
  }
})(typeof window !== 'undefined' ? window : globalThis);
