
"use strict";

// =============================================
// JORNADA PAITER-SURUÍ
// CAÇA-PALAVRAS INTEGRADO AO SUPABASE
// =============================================

(() => {

    const TABELA = "caca_palavras";

    const CHAVE_LOCAL = "paiter_cacas_lab_v1";

    const CHAVE_RESULTADO = "paiterResultadoCaca";

    const CHAVE_HISTORICO = "paiterHistoricoCaca";

    const $ = id => document.getElementById(id);

    let atividades = [];
    let licoes = [];
    let jogo = null;
    let trabalhando = false;

    // =========================================
    // AUTENTICAÇÃO ADMINISTRATIVA
    // =========================================

    function obterToken() {

        let sessao;

        try {
            sessao = JSON.parse(
                sessionStorage.getItem("paiterAdminSessao")
                || "null"
            );
        } catch {
            sessao = null;
        }

        if (!sessao || !sessao.access_token) {
            throw new Error(
                "Sessão expirada. Faça login novamente."
            );
        }

        return sessao.access_token;
    }

    // =========================================
    // CONEXÃO COM SUPABASE
    // =========================================

    async function requisicao(
        caminho,
        opcoes = {},
        autenticada = false
    ) {

        const headers = {
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
            ...(opcoes.headers || {})
        };

        if (autenticada) {
            headers.Authorization =
                "Bearer " + obterToken();
        }

        const resposta = await fetch(
            SUPABASE_URL.replace(/\/$/, "") +
            "/rest/v1/" + caminho,
            {
                ...opcoes,
                headers
            }
        );

        if (!resposta.ok) {

            if (resposta.status === 401) {
                throw new Error(
                    "Sessão inválida ou expirada."
                );
            }

            if (resposta.status === 403) {
                throw new Error(
                    "Você não possui autorização para esta operação."
                );
            }

            const detalhes = await resposta.text();

            throw new Error(
                "Erro " + resposta.status +
                ": " + detalhes.slice(0, 250)
            );
        }

        if (resposta.status === 204) {
            return null;
        }

        const texto = await resposta.text();

        return texto ? JSON.parse(texto) : null;
    }

    // =========================================
    // FUNÇÕES AUXILIARES
    // =========================================

    function normalizar(texto) {

        return String(texto)
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toUpperCase()
            .replace(/[^A-Z]/g, "");
    }

    function criarElemento(tag, texto, classe) {

        const elemento = document.createElement(tag);

        if (texto !== undefined) {
            elemento.textContent = texto;
        }

        if (classe) {
            elemento.className = classe;
        }

        return elemento;
    }

    function criarBotao(texto, acao, classe) {

        const botao = criarElemento(
            "button",
            texto,
            classe
        );

        botao.type = "button";

        botao.addEventListener("click", acao);

        return botao;
    }

    function informar(texto, erro = false) {

        const campo = $("status");

        if (!campo) return;

        campo.textContent = texto;

        campo.style.color = erro
            ? "#a52e35"
            : "#315b45";
    }

    function lerLocal(chave, padrao = []) {

        try {

            const valor = localStorage.getItem(chave);

            return valor
                ? JSON.parse(valor)
                : padrao;

        } catch {

            return padrao;
        }
    }

    function validarPalavras(palavras) {

        if (
            !Array.isArray(palavras) ||
            palavras.length < 2 ||
            palavras.length > 20
        ) {
            throw new Error(
                "Cadastre entre 2 e 20 palavras."
            );
        }

        const normalizadas = palavras.map(normalizar);

        if (
            palavras.some(p =>
                !/^[\p{L}\p{M}]+$/u.test(p)
            )
        ) {
            throw new Error(
                "Digite somente letras, uma palavra por linha."
            );
        }

        if (
            normalizadas.some(p =>
                p.length < 2 || p.length > 12
            )
        ) {
            throw new Error(
                "Cada palavra deve possuir de 2 a 12 letras."
            );
        }

        if (
            new Set(normalizadas).size !==
            normalizadas.length
        ) {
            throw new Error(
                "Existem palavras repetidas."
            );
        }

        return normalizadas;
    }

    // =========================================
    // CARREGAR LIÇÕES
    // =========================================

    async function carregarLicoes() {

        licoes = await requisicao(
            "licoes?select=id,titulo&order=titulo.asc"
        ) || [];

        const campo = $("licao");

        if (!campo) return;

        campo.replaceChildren();

        campo.appendChild(
            new Option("Atividade geral", "")
        );

        licoes.forEach(licao => {

            campo.appendChild(
                new Option(
                    licao.titulo,
                    String(licao.id)
                )
            );

        });
    }

    // =========================================
    // CARREGAR ATIVIDADES ADMINISTRATIVAS
    // =========================================

    async function carregarAdmin() {

        atividades = await requisicao(
            TABELA +
            "?select=*&order=created_at.desc",
            {},
            true
        ) || [];

        renderizarAdmin();
    }

    function atualizarIndicadores() {

        $("total-atividades").textContent =
            atividades.length;

        $("total-publicados").textContent =
            atividades.filter(a => a.publicado).length;

        $("total-rascunhos").textContent =
            atividades.filter(a => !a.publicado).length;
    }

    function renderizarAdmin() {

        const area = $("cadastrados");

        area.replaceChildren();

        atualizarIndicadores();

        if (!atividades.length) {

            area.appendChild(
                criarElemento(
                    "p",
                    "Nenhuma atividade cadastrada."
                )
            );

            return;
        }

        atividades.forEach(atividade => {

            const card = criarElemento(
                "article",
                undefined,
                "item"
            );

            card.appendChild(
                criarElemento("h3", atividade.titulo)
            );

            card.appendChild(
                criarElemento(
                    "span",
                    atividade.publicado
                        ? "PUBLICADO"
                        : "RASCUNHO",
                    atividade.publicado
                        ? "selo-publicado"
                        : "selo-rascunho"
                )
            );

            const licao = licoes.find(
                l => String(l.id) ===
                    String(atividade.licao_id)
            );

            card.appendChild(
                criarElemento(
                    "p",
                    "Lição: " +
                    (licao
                        ? licao.titulo
                        : "Atividade geral")
                )
            );

            card.appendChild(
                criarElemento(
                    "p",
                    atividade.palavras.length +
                    " palavras cadastradas"
                )
            );

            const palavras = criarElemento("div");

            atividade.palavras.forEach(palavra => {

                palavras.appendChild(
                    criarElemento(
                        "span",
                        palavra,
                        "palavra"
                    )
                );

            });

            card.appendChild(palavras);

            const acoes = criarElemento(
                "div",
                undefined,
                "acoes"
            );

            acoes.appendChild(
                criarBotao(
                    "Editar",
                    () => editarAtividade(atividade.id)
                )
            );

            acoes.appendChild(
                criarBotao(
                    atividade.publicado
                        ? "Despublicar"
                        : "Publicar",
                    () => alterarPublicacao(atividade.id),
                    "botao-secundario"
                )
            );

            acoes.appendChild(
                criarBotao(
                    "Excluir",
                    () => excluirAtividade(atividade.id),
                    "botao-excluir"
                )
            );

            card.appendChild(acoes);

            area.appendChild(card);

        });
    }

    // =========================================
    // SALVAR ATIVIDADE
    // =========================================

    async function salvarAtividade(evento) {

        evento.preventDefault();

        if (trabalhando) return;

        const botao = $("botao-salvar");

        try {

            const titulo = $("titulo").value.trim();

            const palavras = $("palavras")
                .value
                .split(/\r?\n/)
                .map(p => p.trim())
                .filter(Boolean);

            if (!titulo || titulo.length > 120) {
                throw new Error("Informe um título válido.");
            }

            validarPalavras(palavras);

            const id = $("id").value;

            const dados = {
                titulo,
                palavras,
                licao_id: $("licao").value || null,
                publicado: $("publicado").checked
            };

            trabalhando = true;

            botao.disabled = true;

            botao.textContent = "Salvando...";

            informar("Enviando dados ao Supabase...");

            const resultado = await requisicao(
                id
                    ? TABELA + "?id=eq." +
                        encodeURIComponent(id)
                    : TABELA,
                {
                    method: id ? "PATCH" : "POST",
                    headers: {
                        "Prefer": "return=representation"
                    },
                    body: JSON.stringify(dados)
                },
                true
            );

            if (!resultado || resultado.length !== 1) {
                throw new Error(
                    "O banco não confirmou a gravação."
                );
            }

            limparFormulario();

            await carregarAdmin();

            informar(
                "Atividade salva no Supabase com sucesso!"
            );

        } catch (erro) {

            informar(erro.message, true);

        } finally {

            trabalhando = false;

            botao.disabled = false;

            botao.textContent = $("id").value
                ? "Salvar alterações"
                : "Salvar atividade";
        }
    }

    // =========================================
    // EDITAR ATIVIDADE
    // =========================================

    function editarAtividade(id) {

        if (trabalhando) return;

        const atividade = atividades.find(
            a => a.id === id
        );

        if (!atividade) return;

        $("id").value = atividade.id;

        $("titulo").value = atividade.titulo;

        $("licao").value =
            atividade.licao_id || "";

        $("palavras").value =
            atividade.palavras.join("\n");

        $("publicado").checked =
            atividade.publicado;

        $("titulo-formulario").textContent =
            "Editar atividade";

        $("botao-salvar").textContent =
            "Salvar alterações";

        $("cancelar-edicao").hidden = false;

        $("form").scrollIntoView({
            behavior: "smooth"
        });
    }

    function limparFormulario() {

        $("form").reset();

        $("id").value = "";

        $("titulo-formulario").textContent =
            "Cadastrar nova atividade";

        $("botao-salvar").textContent =
            "Salvar atividade";

        $("cancelar-edicao").hidden = true;
    }

    // =========================================
    // PUBLICAR OU DESPUBLICAR
    // =========================================

    async function alterarPublicacao(id) {

        if (trabalhando) return;

        const atividade = atividades.find(
            a => a.id === id
        );

        if (!atividade) return;

        try {

            trabalhando = true;

            if (!atividade.publicado) {
                validarPalavras(atividade.palavras);
            }

            const resultado = await requisicao(
                TABELA + "?id=eq." +
                encodeURIComponent(id),
                {
                    method: "PATCH",
                    headers: {
                        "Prefer": "return=representation"
                    },
                    body: JSON.stringify({
                        publicado: !atividade.publicado
                    })
                },
                true
            );

            if (!resultado || resultado.length !== 1) {
                throw new Error(
                    "A publicação não foi confirmada."
                );
            }

            await carregarAdmin();

            informar(
                atividade.publicado
                    ? "Atividade despublicada."
                    : "Atividade publicada para os estudantes!"
            );

        } catch (erro) {

            informar(erro.message, true);

        } finally {

            trabalhando = false;
        }
    }

    // =========================================
    // EXCLUIR ATIVIDADE
    // =========================================

    async function excluirAtividade(id) {

        if (trabalhando) return;

        const atividade = atividades.find(
            a => a.id === id
        );

        if (!atividade) return;

        if (!confirm(
            'Deseja excluir a atividade "' +
            atividade.titulo + '"?'
        )) {
            return;
        }

        try {

            trabalhando = true;

            const resultado = await requisicao(
                TABELA + "?id=eq." +
                encodeURIComponent(id),
                {
                    method: "DELETE",
                    headers: {
                        "Prefer": "return=representation"
                    }
                },
                true
            );

            if (!resultado || resultado.length !== 1) {
                throw new Error(
                    "A exclusão não foi confirmada."
                );
            }

            if ($("id").value === id) {
                limparFormulario();
            }

            await carregarAdmin();

            informar("Atividade excluída com sucesso.");

        } catch (erro) {

            informar(erro.message, true);

        } finally {

            trabalhando = false;
        }
    }

    // =========================================
    // RECUPERAR ATIVIDADES LOCAIS ANTIGAS
    // =========================================

    function carregarAtividadesLocais() {

        if (trabalhando) return;

        const area = $("atividades-locais");

        area.replaceChildren();

        const dados = lerLocal(CHAVE_LOCAL);

        const locais = Array.isArray(dados)
            ? dados
            : [];

        if (!locais.length) {

            area.appendChild(
                criarElemento(
                    "p",
                    "Nenhuma atividade antiga encontrada neste navegador."
                )
            );

            return;
        }

        locais.forEach(atividade => {

            if (!Array.isArray(atividade.palavras)) {
                return;
            }

            const card = criarElemento(
                "article",
                undefined,
                "item"
            );

            card.appendChild(
                criarElemento("h3", atividade.titulo)
            );

            card.appendChild(
                criarElemento(
                    "p",
                    atividade.palavras.join(", ")
                )
            );

            card.appendChild(
                criarBotao(
                    "Copiar para formulário",
                    () => {

                        if (trabalhando) return;

                        limparFormulario();

                        $("titulo").value =
                            atividade.titulo;

                        $("palavras").value =
                            atividade.palavras.join("\n");

                        $("publicado").checked = false;

                        informar(
                            "Revise os dados e clique em Salvar atividade. Evite cadastrar duplicatas."
                        );

                        $("form").scrollIntoView({
                            behavior: "smooth"
                        });
                    }
                )
            );

            area.appendChild(card);

        });
    }

    // =========================================
    // ÁREA DO ESTUDANTE
    // =========================================

    async function carregarJogos() {

        const area = $("lista");

        try {

            atividades = await requisicao(
                TABELA +
                "?select=id,titulo,palavras,licao_id" +
                "&publicado=eq.true" +
                "&order=created_at.asc"
            ) || [];

            area.replaceChildren();

            if (!atividades.length) {

                area.appendChild(
                    criarElemento(
                        "p",
                        "Nenhuma atividade publicada no momento."
                    )
                );

                return;
            }

            atividades.forEach(atividade => {

                const card = criarElemento(
                    "article",
                    undefined,
                    "item"
                );

                card.appendChild(
                    criarElemento("h3", atividade.titulo)
                );

                card.appendChild(
                    criarElemento(
                        "p",
                        atividade.palavras.length +
                        " palavras para encontrar."
                    )
                );

                card.appendChild(
                    criarBotao(
                        "Jogar agora",
                        () => iniciarJogo(atividade.id)
                    )
                );

                area.appendChild(card);

            });

        } catch (erro) {

            area.replaceChildren(
                criarElemento(
                    "p",
                    "Não foi possível carregar os jogos. " +
                    erro.message
                ),
                criarBotao(
                    "Tentar novamente",
                    carregarJogos
                )
            );
        }
    }

    // =========================================
    // GERADOR DO CAÇA-PALAVRAS
    // =========================================

    function montarGrade(palavras) {

        const tamanho = Math.max(
            12,
            ...palavras.map(p => p.length + 1),
            Math.ceil(Math.sqrt(
                palavras.join("").length * 1.4
            ))
        );

        const direcoes = [
            [0, 1],
            [1, 0],
            [1, 1],
            [-1, 1],
            [0, -1],
            [-1, 0],
            [-1, -1],
            [1, -1]
        ];

        const ordenadas = [...palavras].sort(
            (a, b) => b.length - a.length
        );

        for (let tentativa = 0; tentativa < 100; tentativa++) {

            const grade = Array.from(
                { length: tamanho },
                () => Array(tamanho).fill("")
            );

            let sucesso = true;

            for (const palavra of ordenadas) {

                let colocada = false;

                for (let t = 0; t < 500; t++) {

                    const [dr, dc] = direcoes[
                        Math.floor(
                            Math.random() * direcoes.length
                        )
                    ];

                    const r = Math.floor(
                        Math.random() * tamanho
                    );

                    const c = Math.floor(
                        Math.random() * tamanho
                    );

                    const rf =
                        r + dr * (palavra.length - 1);

                    const cf =
                        c + dc * (palavra.length - 1);

                    if (
                        rf < 0 || rf >= tamanho ||
                        cf < 0 || cf >= tamanho
                    ) {
                        continue;
                    }

                    const conflito = [...palavra].some(
                        (letra, i) => {

                            const atual =
                                grade[r + dr * i][c + dc * i];

                            return atual && atual !== letra;
                        }
                    );

                    if (conflito) continue;

                    [...palavra].forEach((letra, i) => {

                        grade[r + dr * i][c + dc * i] =
                            letra;

                    });

                    colocada = true;

                    break;
                }

                if (!colocada) {

                    sucesso = false;

                    break;
                }
            }

            if (sucesso) {

                const alfabeto =
                    "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

                grade.forEach(linha => {

                    linha.forEach((letra, i) => {

                        if (!letra) {

                            linha[i] = alfabeto[
                                Math.floor(
                                    Math.random() * 26
                                )
                            ];
                        }

                    });

                });

                return grade;
            }
        }

        return null;
    }

    // =========================================
    // INICIAR JOGO
    // =========================================

    function iniciarJogo(id) {

        const atividade = atividades.find(
            a => a.id === id
        );

        if (!atividade) return;

        try {

            const palavras = validarPalavras(
                atividade.palavras
            );

            const grade = montarGrade(palavras);

            if (!grade) {
                throw new Error(
                    "Não foi possível montar a grade. Tente novamente."
                );
            }

            jogo = {
                atividade,
                palavras,
                grade,
                encontradas: new Set(),
                inicio: null,
                finalizado: false
            };

            $("jogo").hidden = false;

            $("resultado-caca").hidden = true;

            $("finalizar-jogo").disabled = false;

            $("titulo-jogo").textContent =
                atividade.titulo;

            $("mensagem").textContent =
                "Selecione a primeira e a última letra.";

            desenharGrade();

            atualizarPlacar();

            $("jogo").scrollIntoView({
                behavior: "smooth"
            });

        } catch (erro) {

            alert(erro.message);
        }
    }

    // =========================================
    // DESENHAR GRADE
    // =========================================

    function desenharGrade() {

        const area = $("grade");

        area.replaceChildren();

        const tamanho = jogo.grade.length;

        area.style.gridTemplateColumns =
            `repeat(${tamanho}, clamp(24px, 4vw, 36px))`;

        jogo.grade.forEach((linha, r) => {

            linha.forEach((letra, c) => {

                const botao = criarBotao(
                    letra,
                    () => selecionarLetra(r, c)
                );

                botao.dataset.r = r;

                botao.dataset.c = c;

                botao.setAttribute(
                    "aria-label",
                    letra + ", linha " + (r + 1) +
                    ", coluna " + (c + 1)
                );

                area.appendChild(botao);

            });

        });

    }

    // =========================================
    // ATUALIZAR PLACAR
    // =========================================

    function atualizarPlacar() {

        const total = jogo.palavras.length;
        const encontradas = jogo.encontradas.size;

        const percentual = Math.round(
            encontradas / total * 100
        );

        $("total-palavras").textContent = total;

        $("palavras-encontradas").textContent =
            encontradas;

        $("palavras-restantes").textContent =
            total - encontradas;

        $("barra-caca").style.width =
            percentual + "%";

        $("progresso-caca").setAttribute(
            "aria-valuenow",
            percentual
        );

        const area = $("palavras-jogo");

        area.replaceChildren();

        jogo.atividade.palavras.forEach(
            (palavra, i) => {

                const encontrada =
                    jogo.encontradas.has(
                        jogo.palavras[i]
                    );

                area.appendChild(
                    criarElemento(
                        "span",
                        palavra,
                        encontrada
                            ? "palavra feito"
                            : "palavra"
                    )
                );

            }
        );

    }

    // =========================================
    // SELECIONAR LETRAS
    // =========================================

    function selecionarLetra(r, c) {

        if (!jogo || jogo.finalizado) return;

        const area = $("grade");

        const celula = (linha, coluna) =>
            area.querySelector(
                `[data-r="${linha}"][data-c="${coluna}"]`
            );

        if (!jogo.inicio) {

            jogo.inicio = [r, c];

            celula(r, c).classList.add(
                "selecionado"
            );

            $("mensagem").textContent =
                "Agora selecione a última letra.";

            return;
        }

        const [r0, c0] = jogo.inicio;

        jogo.inicio = null;

        area.querySelectorAll(".selecionado")
            .forEach(botao => {

                botao.classList.remove(
                    "selecionado"
                );

            });

        const distanciaR = Math.abs(r - r0);
        const distanciaC = Math.abs(c - c0);

        if (
            !(r === r0 ||
              c === c0 ||
              distanciaR === distanciaC)
        ) {

            $("mensagem").textContent =
                "Selecione uma linha reta.";

            return;
        }

        const dr = Math.sign(r - r0);
        const dc = Math.sign(c - c0);

        const tamanho = Math.max(
            distanciaR,
            distanciaC
        ) + 1;

        if (tamanho < 2) {

            $("mensagem").textContent =
                "Selecione a primeira letra novamente.";

            return;
        }

        let texto = "";

        const posicoes = [];

        for (let i = 0; i < tamanho; i++) {

            const linha = r0 + dr * i;
            const coluna = c0 + dc * i;

            texto += jogo.grade[linha][coluna];

            posicoes.push([linha, coluna]);

        }

        const invertido = [...texto]
            .reverse()
            .join("");

        const palavra = jogo.palavras.find(
            p => p === texto || p === invertido
        );

        if (!palavra) {

            $("mensagem").textContent =
                "Palavra incorreta. Tente novamente!";

            return;
        }

        if (jogo.encontradas.has(palavra)) {

            $("mensagem").textContent =
                "Você já encontrou essa palavra.";

            return;
        }

        jogo.encontradas.add(palavra);

        posicoes.forEach(([linha, coluna]) => {

            celula(linha, coluna)
                .classList.add("encontrada");

        });

        atualizarPlacar();

        $("mensagem").textContent =
            "Parabéns! Palavra encontrada!";

        if (
            jogo.encontradas.size ===
            jogo.palavras.length
        ) {

            finalizarJogo(true);

        }

    }

    // =========================================
    // FINALIZAR E SALVAR RESULTADO
    // =========================================

    function finalizarJogo(automatico = false) {

        if (!jogo || jogo.finalizado) return;

        const total = jogo.palavras.length;

        const encontradas =
            jogo.encontradas.size;

        if (
            !automatico &&
            encontradas < total &&
            !confirm(
                "Deseja finalizar sem encontrar todas as palavras?"
            )
        ) {
            return;
        }

        jogo.finalizado = true;

        jogo.inicio = null;

        const percentual = Math.round(
            encontradas / total * 100
        );

        const resultado = {

            data: new Date().toLocaleString("pt-BR"),

            dataISO: new Date().toISOString(),

            atividade_id: jogo.atividade.id,

            titulo: jogo.atividade.titulo,

            encontradas,

            total,

            percentual,

            concluido: encontradas === total

        };

        let salvo = true;

        try {

            const dados = lerLocal(
                CHAVE_HISTORICO
            );

            const historico = Array.isArray(dados)
                ? dados
                : [];

            historico.push(resultado);

            localStorage.setItem(
                CHAVE_RESULTADO,
                JSON.stringify(resultado)
            );

            localStorage.setItem(
                CHAVE_HISTORICO,
                JSON.stringify(historico)
            );

        } catch {

            salvo = false;

        }

        $("grade").querySelectorAll("button")
            .forEach(botao => {

                botao.disabled = true;

                botao.classList.remove(
                    "selecionado"
                );

            });

        $("finalizar-jogo").disabled = true;

        $("resultado-palavras").textContent =
            encontradas + "/" + total;

        $("resultado-mensagem").textContent =
            (encontradas === total
                ? "Parabéns! Você encontrou todas as palavras!"
                : "Você encontrou " + percentual +
                  "% das palavras.") +
            (salvo
                ? ""
                : " Não foi possível salvar o resultado neste navegador.");

        $("mensagem").textContent =
            "Atividade finalizada.";

        $("resultado-caca").hidden = false;

        $("resultado-caca").scrollIntoView({
            behavior: "smooth"
        });

    }

    // =========================================
    // REINICIAR ATIVIDADE
    // =========================================

    function reiniciarJogo() {

        if (!jogo) return;

        if (
            !jogo.finalizado &&
            jogo.encontradas.size > 0 &&
            !confirm("Deseja reiniciar o jogo?")
        ) {
            return;
        }

        iniciarJogo(jogo.atividade.id);

    }

    // =========================================
    // INICIALIZAR ADMINISTRADOR
    // =========================================

    async function iniciarAdmin() {

        $("form").addEventListener(
            "submit",
            salvarAtividade
        );

        $("cancelar-edicao").addEventListener(
            "click",
            () => {
                if (!trabalhando) limparFormulario();
            }
        );

        $("importar-locais").addEventListener(
            "click",
            carregarAtividadesLocais
        );

        try {

            await carregarLicoes();

            await carregarAdmin();

            informar(
                "Conexão com o Supabase realizada."
            );

        } catch (erro) {

            informar(erro.message, true);

            $("cadastrados").textContent =
                "Não foi possível carregar as atividades.";

        }

    }

    // =========================================
    // INICIALIZAR ESTUDANTE
    // =========================================

    function iniciarEstudante() {

        $("reiniciar-jogo").addEventListener(
            "click",
            reiniciarJogo
        );

        $("jogar-novamente").addEventListener(
            "click",
            reiniciarJogo
        );

        $("finalizar-jogo").addEventListener(
            "click",
            () => finalizarJogo(false)
        );

        carregarJogos();

    }

    // =========================================
    // INICIALIZAÇÃO GERAL
    // =========================================

    function inicializar() {

        const admin = $("area-administrativa");

        if ($("form") && admin) {

            if (!admin.hidden) {

                iniciarAdmin();

            } else {

                const observador =
                    new MutationObserver(() => {

                        if (!admin.hidden) {

                            observador.disconnect();

                            iniciarAdmin();

                        }

                    });

                observador.observe(admin, {
                    attributes: true,
                    attributeFilter: ["hidden"]
                });

            }

        } else if ($("lista")) {

            iniciarEstudante();

        }

    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            inicializar
        );

    } else {

        inicializar();

    }

})();
