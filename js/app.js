const { createApp } = Vue;

createApp({
    data() {
        return {
            periodoSelecionado: "2026/1",
            filtroPPC: "20261",
            filtroSemestre: 1,
            filtroApenasDemanda: false,
            demandaAlunos: {},
            demandaCarregada: false,
            disciplinas: [],
            grade: [],
            showModal: false,
            aulaEditando: { uid: '' },
            selectedSubject: null,
            movingAulaUid: null,
            discSendoArrastada: null,
            dias: ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"],
            horarios: [
                { id: "M1", label: "07:30 - 09:30" }, { id: "M2", label: "09:30 - 11:30" },
                { id: "T1", label: "13:30 - 15:30" }, { id: "T2", label: "15:30 - 17:30" }
            ],
            REGRAS_OFERTA: {
                "2026/1": { "20261": [1], "20251": [2, 4, 6, 8] },
                "2026/2": { "20261": [2], "20251": [3, 5, 7] },
                "2027/1": { "20261": [1, 3], "20251": [4, 6, 8] },
                "2027/2": { "20261": [2, 4], "20251": [5, 7] },
                "2028/1": { "20261": [1, 3, 5], "20251": [6, 8] },
                "2028/2": { "20261": [2, 4, 6], "20251": [7] },
                "2029/1": { "20261": [1, 3, 5, 7], "20251": [8] },
                "2029/2": { "20261": [2, 4, 6, 8], "20251": [] },
                "2030/1": { "20261": [1, 3, 5, 7], "20251": [] },
            }
        }
    },
    computed: {
        periodos() { return Object.keys(this.REGRAS_OFERTA); },
        disciplinasFiltradas() {
            const permitidos = this.REGRAS_OFERTA[this.periodoSelecionado]?.[this.filtroPPC] || [];
            return this.disciplinas.filter(d => {
                const semD = d[`ppc_${this.filtroPPC}`] || d[`PPC_${this.filtroPPC}`];
                const matchSemestre = semD == this.filtroSemestre;
                const matchRegra = permitidos.includes(Number(semD));
                const matchDemanda = this.filtroApenasDemanda ? this.getListaAlunos(d.codigo).length > 0 : true;
                return matchSemestre && matchRegra && matchDemanda;
            });
        },
        conflitosDetectados() {
            let conflitos = [];
            this.dias.forEach(dia => {
                this.horarios.forEach(h => {
                    const aulas = this.getAulasNoSlot(dia, h.id);
                    if (aulas.length > 1) {
                        for (let i = 0; i < aulas.length; i++) {
                            for (let j = i + 1; j < aulas.length; j++) {
                                const a1 = aulas[i]; const a2 = aulas[j];
                                const comuns = (this.demandaAlunos[a1.codigo] || []).filter(al => (this.demandaAlunos[a2.codigo] || []).includes(al));
                                if (comuns.length > 0) conflitos.push({ dia, horario: h.label, msg: `${a1.codigo} e ${a2.codigo} têm ${comuns.length} alunos em comum.` });
                                if (a1.ppc === a2.ppc && a1.semestre === a2.semestre && a1.codigo !== a2.codigo) conflitos.push({ dia, horario: h.label, msg: `Choque Curricular: Mesmo PPC e Semestre (${a1.semestre}º).` });
                            }
                        }
                    }
                });
            });
            return conflitos;
        }
    },
    async mounted() {
        try {
            const res = await fetch('data/disciplinas_obrigatorias.json');
            this.disciplinas = await res.json();

            const saved = localStorage.getItem('UFMT_SISTEMA_V12');
            if (saved) {
                const parsed = JSON.parse(saved);
                // PROTEÇÃO: Verifica se o que está salvo é realmente um Array
                // Se for um Objeto antigo (legado), ele ignora e começa um Array vazio []
                this.grade = Array.isArray(parsed) ? parsed : [];
            } else {
                this.grade = [];
            }
        } catch (e) {
            console.error("Erro ao carregar dados oficiais.");
            this.grade = [];
        }
    },
    methods: {
        getSemestresOfertados(ppc) { return this.REGRAS_OFERTA[this.periodoSelecionado]?.[ppc] || []; },
        getDisciplinasPorPPCeSem(ppc, s) { return this.disciplinas.filter(d => (d[`ppc_${ppc}`] || d[`PPC_${ppc}`]) == s); },
        estaAlocada(cod) { return this.grade.some(a => a.codigo === cod && a.periodo === this.periodoSelecionado); },
        getListaAlunos(cod) { return this.demandaAlunos[cod] || []; },
        toggleSelection(d) { this.selectedSubject = (this.selectedSubject?.codigo === d.codigo) ? null : d; },
        cellClicked(dia, horaId) { if (this.selectedSubject) { this.prepararNovaAula(this.selectedSubject, dia, horaId); this.selectedSubject = null; } },
        onDragStartExternal(e, d) { this.discSendoArrastada = d; this.movingAulaUid = null; },
        onDragStartInternal(e, a) { this.movingAulaUid = a.uid; this.discSendoArrastada = null; },
        onDrop(e, dia, horaId) {
            if (this.movingAulaUid) {
                const a = this.grade.find(x => x.uid === this.movingAulaUid);
                if (a) { a.dia = dia; a.horaId = horaId; this.persistir(); }
                this.movingAulaUid = null;
            } else if (this.discSendoArrastada) {
                this.prepararNovaAula(this.discSendoArrastada, dia, horaId);
                this.discSendoArrastada = null;
            }
        },
        prepararNovaAula(d, dia, horaId) {
            const semD = d[`ppc_${this.filtroPPC}`] || d[`PPC_${this.filtroPPC}`];
            this.aulaEditando = { uid: 'ID'+Date.now(), codigo: d.codigo, nome: d.nome, semestre: semD, periodo: this.periodoSelecionado, ppc: this.filtroPPC, dia, horaId, turma: "A", professor: "A definir", sala: "S/N", tipo: "Teórica" };
            this.showModal = true;
        },
        triggerInputDemanda() { this.$refs.fileDemanda.click(); },
        lerArquivoDemanda(e) {
            const r = new FileReader();
            r.onload = (ev) => {
                const json = JSON.parse(ev.target.result);
                if (json.consolidado) {
                    let mapa = {};
                    Object.values(json.consolidado).forEach(ppc => Object.values(ppc).forEach(sem => Object.entries(sem).forEach(([cod, info]) => mapa[cod] = info.lista_alunos || [])));
                    this.demandaAlunos = mapa; this.demandaCarregada = true;
                }
            };
            r.readAsText(e.target.files[0]);
        },
        getAulasNoSlot(dia, hId) {
            // PROTEÇÃO EXTRA: Garante que this.grade seja array antes de filtrar
            if (!Array.isArray(this.grade)) {
                this.grade = [];
                return [];
            }
            return this.grade.filter(a => a.dia === dia && a.horaId === hId && a.periodo === this.periodoSelecionado);
        },
        salvarAula() { this.grade = this.grade.filter(a => a.uid !== this.aulaEditando.uid); this.grade.push({ ...this.aulaEditando }); this.persistir(); this.showModal = false; },
        abrirEdicao(a) { this.aulaEditando = { ...a }; this.showModal = true; },
        removerAula(uid) { if (confirm("Remover?")) { this.grade = this.grade.filter(a => a.uid !== uid); this.persistir(); } },
        getColor(s) { return { 1: "#e3f2fd", 2: "#f1f8e9", 3: "#fff3e0", 4: "#f3e5f5", 5: "#efebe9", 6: "#e0f2f1", 7: "#fffde7", 8: "#ffebee" }[s] || "#f1f5f9"; },
        exportarJSON() { const b = new Blob([JSON.stringify(this.grade, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `grade.json`; a.click(); },
        triggerInputGrade() { this.$refs.fileGrade.click(); },
        lerArquivoGrade(e) { const r = new FileReader(); r.onload = (ev) => { this.grade = JSON.parse(ev.target.result); this.persistir(); }; r.readAsText(e.target.files[0]); },
        persistir() { localStorage.setItem('UFMT_SISTEMA_V12', JSON.stringify(this.grade)); },
        resetar() { if (confirm("Limpar tudo?")) { this.grade = []; this.persistir(); } }
    }
}).mount('#app');