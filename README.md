# Radar da Via

Aplicativo web progressivo (PWA) de roteamento e mobilidade ativa desenvolvido para calcular trajetos de **menor exposição ao risco** para pedestres e ciclistas no entorno do **Colégio Estadual Júlio de Castilhos (Julinho)**, em Porto Alegre/RS.

🔗 **Acesse a aplicação em produção:** [https://radarvia.netlify.app](https://radarvia.netlify.app)

---

## Sobre o Projeto

Aplicativos convencionais de navegação otimizam o tempo de deslocamento para automóveis e ignoram a vulnerabilidade de quem circula a pé ou de bicicleta. O **Radar da Via** nasceu como um projeto de extensão universitária em parceria entre estudantes de Tecnologia da Informação da **UniRitter** e alunos do **Colégio Estadual Júlio de Castilhos**, unindo ciência de dados abertos, geoprocessamento e participação comunitária para apoiar deslocamentos mais seguros no entorno escolar.

---

## Diagnóstico e Evidências

Antes do desenvolvimento do sistema, o problema foi mensurado por meio de pesquisa de campo com a comunidade escolar e cruzamento com bases públicas de sinistros de trânsito:

| Fonte | Indicador | Resultado |
| :--- | :--- | :--- |
| **Pesquisa de Campo** ($n = 27$) | Percepção de insegurança na região | **81,5%** não se sentem seguros circulando na via |
| **Pesquisa de Campo** ($n = 27$) | Comportamento viário | **70,4%** apontam desrespeito dos motoristas nas travessias |
| **Pesquisa de Campo** ($n = 27$) | Infraestrutura e inclusão | **55,6%** relatam falhas de acessibilidade na região |
| **DataPOA (2021–2026)** ($n = 30$) | Tipologia dos sinistros no perímetro | **80%** dos registros com pedestres/ciclistas são atropelamentos |
| **DataPOA (2021–2026)** | Ponto de maior concentração | **10 sinistros** no cruzamento Av. João Pessoa × Av. Jerônimo de Ornelas (8 atropelamentos e 2 ciclistas) |
| **Painel EPTC / ObservaMob** | Letalidade no recorte | **2 acidentes fatais** registrados (2024 e 2026) |

---

## Funcionalidades Principais

* **Traça (A pé e Bicicleta):** Calcula rotas alternativas ponderando gravidade, proximidade e recência dos sinistros históricos, injetando polígonos de desvio (`avoid_polygons`) sobre os pontos críticos da região.
* **Transparência e Auditoria (*"Dá para conferir"*):** Lista todas as ocorrências oficiais e relatos ativos em um **raio de 28 metros** do traçado escolhido antes da partida e permite auditar os pesos e critérios utilizados pelo modelo.
* **Relata (Colaboração Comunitária):** Permite que estudantes e moradores registrem novos pontos de risco (iluminação precária, falta de sinalização, travessia perigosa ou barreiras de acessibilidade) diretamente no mapa.
* **Avisa (Navegação Assistida):** Modo de orientação em tela cheia com instruções curva a curva, tempo estimado e alertas visuais e por voz em português (PT-BR) ao se aproximar de pontos críticos.
* **PWA Leve e Offline-First:** Funciona diretamente no navegador do celular ou computador sem necessidade de instalação via loja, utilizando *Service Worker* para cache da interface e dos blocos de mapa já carregados.

---

## Arquitetura e Stack Tecnológica

* **Frontend:** HTML5, CSS3 e JavaScript puro (ES6+), estruturado como Progressive Web App (`sw.js`).
* **Camada Cartográfica:** [Leaflet](https://leafletjs.com/) + [OpenStreetMap](https://www.openstreetmap.org/) para renderização leve da malha urbana.
* **Motor de Roteamento:** API [OpenRouteService / HeiGIT](https://openrouteservice.org/) com suporte a `avoid_polygons` para desvio dinâmico de áreas críticas.
* **Banco de Dados e Segurança:** [Supabase](https://supabase.com/) (PostgreSQL) com políticas de **Row-Level Security (RLS)** e constraints `CHECK` para validação dos relatos colaborativos.
* **Dados Geoespaciais:** Camadas em formato **GeoJSON** (`sinistros_entorno.geojson` e `pontos_criticos.geojson`) consolidadas a partir dos dados abertos do DataPOA e EPTC.
* **Hospedagem:** [Netlify](https://www.netlify.com/) com distribuição via CDN e HTTPS.

---

## Estrutura do Repositório

```text
Radar_Via/
├── index.html                  # Interface principal, camadas Leaflet e controles de navegação
├── api.js                      # Integração com OpenRouteService (HeiGIT), geocodificação e Supabase
├── risco.js                    # Cálculo de exposição, raio de 28 m e geração de polígonos críticos
├── ui.js                       # Renderização de painéis, auditoria de rotas e síntese de voz (PT-BR)
├── sw.js                       # Service Worker para cache estático e de tiles do mapa
├── config.example.js           # Modelo de configuração das chaves de API
├── sinistros_entorno.geojson   # Base georreferenciada de sinistros (DataPOA 2021–2026)
├── pontos_criticos.geojson     # Polígonos e zonas críticas mapeadas no entorno escolar
└── .gitignore                  # Exclusão de credenciais locais e dados brutos
