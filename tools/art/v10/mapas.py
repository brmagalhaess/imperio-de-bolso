"""Mapas 21–25 (2026-11-28, pedido do titular): Egito Antigo, Velho Oeste, Reino Medieval, Cidade
dos Robôs e Reino das Nuvens. Fonte única de negócios, nomes (pt/en/es), descrições para a arte e
temas das ilhas. Preços seguem a ADR 0034: 1º negócio de cada mapa = ×1,35 do último do mapa
anterior; depois ×1,15 por negócio; receita 4% do custo; ciclo 12 min; ajudante 4× o custo."""

MAPS = {
    "egito": {
        "title": ("Egito Antigo", "Ancient Egypt", "Antiguo Egipto"), "short": "o Egito",
        "badge": ("Faraó dos negócios", "Construa os 12 negócios do Egito Antigo", 105),
        "theme": "ANCIENT EGYPT desert town", "space": False,
        "edges": "The tile edges get golden desert sand, palm trees, small sphinx statues, clay pots and a blue river oasis.",
        "around": "a calm blue Nile river with gentle small waves",
        "decor": ("a small golden pyramid", "an oasis pond with palm trees"),
        "biz": [
            ("tamaras", "Barraca de Tâmaras", "Date Stand", "Puesto de Dátiles", "a market STALL selling sweet dates with palm leaf roof and clay baskets"),
            ("papiro", "Loja de Papiro", "Papyrus Shop", "Tienda de Papiro", "a PAPYRUS SHOP with rolled scrolls, hieroglyph posters and reed plants"),
            ("camelos", "Aluguel de Camelos", "Camel Rental", "Alquiler de Camellos", "a CAMEL RENTAL stable with cute camels, colorful saddles and a sand-colored tent"),
            ("perfumaria_nilo", "Perfumaria do Nilo", "Nile Perfumery", "Perfumería del Nilo", "a PERFUME SHOP with colorful glass bottles, lotus flowers and blue Egyptian columns"),
            ("especiarias", "Mercado de Especiarias", "Spice Market", "Mercado de Especias", "a SPICE MARKET with big mounds of colorful spices in baskets under striped awnings"),
            ("barco_nilo", "Passeio no Nilo", "Nile Boat Tours", "Paseo por el Nilo", "a NILE BOAT TOUR dock with a little felucca sailboat with a white triangle sail"),
            ("joias_farao", "Joalheria do Faraó", "Pharaoh's Jewelry", "Joyería del Faraón", "a PHARAOH JEWELRY shop with golden collars, scarab gems and a turquoise and gold facade"),
            ("templo_gatos", "Templo dos Gatos", "Cat Temple", "Templo de los Gatos", "a small CAT TEMPLE with golden cat statues, columns and cute cats sleeping on the steps"),
            ("museu_mumias", "Museu das Múmias", "Mummy Museum", "Museo de las Momias", "a funny MUMMY MUSEUM with sarcophagi at the door and a cartoon mummy statue waving"),
            ("obelisco", "Obelisco Dourado", "Golden Obelisk", "Obelisco Dorado", "a tall GOLDEN OBELISK monument with hieroglyphs and a small plaza with torches"),
            ("esfinge", "Esfinge Gigante", "Giant Sphinx", "Esfinge Gigante", "a GIANT SPHINX statue with a lion body and a pharaoh head, sandy stone"),
            ("grande_piramide", "Grande Pirâmide", "Great Pyramid", "Gran Pirámide", "a GREAT PYRAMID with a shining golden capstone and a grand entrance with columns"),
        ],
    },
    "oeste": {
        "title": ("Velho Oeste", "Wild West", "Viejo Oeste"), "short": "o Velho Oeste",
        "badge": ("Rei do faroeste", "Construa os 12 negócios do Velho Oeste", 110),
        "theme": "funny WILD WEST cowboy town", "space": False,
        "edges": "The tile edges get dry orange desert, cactuses, wooden fences, hay bales and wagon wheels; the roads are dusty dirt roads.",
        "around": "a calm blue lake with gentle small waves",
        "decor": ("a water tower made of wood", "a corral with cute horses"),
        "biz": [
            ("ferraria_oeste", "Ferraria do Oeste", "Western Blacksmith", "Herrería del Oeste", "a western BLACKSMITH shop with an anvil, horseshoes and a glowing forge"),
            ("saloon", "Saloon", "Saloon", "Saloon", "a wooden western SALOON with swinging doors, a balcony and a big sign shape without letters"),
            ("armazem_oeste", "Armazém Geral", "General Store", "Almacén General", "a western GENERAL STORE with barrels, sacks of flour and a wooden porch"),
            ("diligencia", "Estação de Diligências", "Stagecoach Station", "Estación de Diligencias", "a STAGECOACH STATION with a red stagecoach and a wooden ticket booth"),
            ("hotel_oeste", "Hotel do Faroeste", "Frontier Hotel", "Hotel del Oeste", "a two-story wooden FRONTIER HOTEL with balconies and flower boxes"),
            ("banco_oeste", "Banco do Oeste", "Western Bank", "Banco del Oeste", "a brick western BANK with a big safe door and gold bags"),
            ("rodeio", "Arena de Rodeio", "Rodeo Arena", "Arena de Rodeo", "a RODEO ARENA with wooden stands, a cute bull and flags"),
            ("xerife", "Gabinete do Xerife", "Sheriff's Office", "Oficina del Sheriff", "a SHERIFF OFFICE with a big golden star badge on the roof and a wooden porch"),
            ("trem_vapor", "Estação de Trem", "Steam Train Station", "Estación de Tren", "a STEAM TRAIN STATION with a little red steam locomotive and a water tank"),
            ("mina_ouro", "Mina de Ouro", "Gold Mine", "Mina de Oro", "a GOLD MINE entrance in a rock hill with mine carts full of gold nuggets"),
            ("rancho", "Rancho de Gado", "Cattle Ranch", "Rancho de Ganado", "a big CATTLE RANCH house with a red barn, a windmill and cute cows"),
            ("forte_oeste", "Forte da Cavalaria", "Cavalry Fort", "Fuerte de Caballería", "a big wooden CAVALRY FORT with log walls, watchtowers and flags"),
        ],
    },
    "medieval": {
        "title": ("Reino Medieval", "Medieval Kingdom", "Reino Medieval"), "short": "o reino medieval",
        "badge": ("Senhor do castelo", "Construa os 12 negócios do Reino Medieval", 115),
        "theme": "fairy tale MEDIEVAL KINGDOM village", "space": False,
        "edges": "The tile edges get green hills, stone walls, flower bushes, banners and small wooden carts; the roads are cobblestone.",
        "around": "a calm blue moat lake with gentle small waves",
        "decor": ("a stone well with a wooden roof", "a little knight training yard with straw targets"),
        "biz": [
            ("forno_aldeia", "Forno da Aldeia", "Village Oven", "Horno de la Aldea", "a medieval VILLAGE BAKERY with a stone oven, bread loaves and a thatched roof"),
            ("taverna_dragao", "Taverna do Dragão", "Dragon Tavern", "Taberna del Dragón", "a cozy medieval TAVERN with a timber frame, a dragon shaped sign without letters and barrels"),
            ("ferreiro", "Ferreiro Real", "Royal Blacksmith", "Herrero Real", "a medieval BLACKSMITH with swords, shields, an anvil and a glowing forge"),
            ("moinho", "Moinho de Vento", "Windmill", "Molino de Viento", "a medieval WINDMILL with big wooden sails and flour sacks"),
            ("estabulo_real", "Estábulo Real", "Royal Stable", "Establo Real", "a ROYAL STABLE with white horses wearing colorful caparisons"),
            ("feira_medieval", "Feira Medieval", "Medieval Fair", "Feria Medieval", "a MEDIEVAL FAIR with striped tents, fruits and banners"),
            ("alquimista", "Loja do Alquimista", "Alchemist Shop", "Tienda del Alquimista", "an ALCHEMIST SHOP with bubbling colorful potions, a crooked roof and a cauldron"),
            ("arena_justas", "Arena de Justas", "Jousting Arena", "Arena de Justas", "a JOUSTING ARENA with colorful stands, lances and a knight on a horse"),
            ("torre_mago", "Torre do Mago", "Wizard Tower", "Torre del Mago", "a tall WIZARD TOWER with a pointy blue roof with stars and a glowing crystal"),
            ("catedral", "Catedral", "Cathedral", "Catedral", "a grand gothic CATHEDRAL with stained glass windows and two towers"),
            ("ninho_dragao", "Ninho do Dragão", "Dragon's Nest", "Nido del Dragón", "a rocky DRAGON NEST with a cute green baby dragon and a pile of gold"),
            ("castelo_real", "Castelo Real", "Royal Castle", "Castillo Real", "a majestic ROYAL CASTLE with tall towers, blue roofs, flags and a drawbridge"),
        ],
    },
    "robos": {
        "title": ("Cidade dos Robôs", "Robot City", "Ciudad de los Robots"), "short": "a cidade dos robôs",
        "badge": ("Mestre dos robôs", "Construa os 12 negócios da Cidade dos Robôs", 120),
        "theme": "funny futuristic ROBOT CITY", "space": False,
        "edges": "The tile is shiny metal plates with glowing cyan lines, small antennas, gears, pipes and solar panels at the edges; the roads have glowing cyan lane lines.",
        "around": "a calm sea of glowing blue liquid with gentle small waves",
        "decor": ("a giant gear fountain", "a charging station plaza with small robot dogs"),
        "biz": [
            ("oficina_robos", "Oficina de Robôs", "Robot Workshop", "Taller de Robots", "a ROBOT WORKSHOP with a mechanical arm, tools and a friendly little robot"),
            ("posto_oleo", "Posto de Óleo", "Oil Station", "Estación de Aceite", "a futuristic OIL STATION for robots with oil pumps and cans"),
            ("baterias", "Loja de Baterias", "Battery Shop", "Tienda de Baterías", "a BATTERY SHOP shaped like a giant glowing battery"),
            ("parafusos", "Fábrica de Parafusos", "Bolt Factory", "Fábrica de Tornillos", "a BOLT FACTORY with giant screws and nuts on the roof and conveyor belts"),
            ("lava_robos", "Lava-Robôs", "Robot Wash", "Lavado de Robots", "a ROBOT WASH with spinning brushes, bubbles and a happy robot inside"),
            ("escola_robos", "Escola de Robôs", "Robot School", "Escuela de Robots", "a ROBOT SCHOOL with a big screen, a bell tower antenna and little robots"),
            ("arena_robos", "Arena de Robôs", "Robot Arena", "Arena de Robots", "a ROBOT BATTLE ARENA dome with flashing lights and two toy robots"),
            ("fabrica_androides", "Fábrica de Androides", "Android Factory", "Fábrica de Androides", "an ANDROID FACTORY with glass tubes holding shiny robots and blue lights"),
            ("data_center", "Data Center", "Data Center", "Centro de Datos", "a futuristic DATA CENTER with blinking server towers and cables"),
            ("laboratorio_ia", "Laboratório de IA", "AI Lab", "Laboratorio de IA", "an AI LAB with a giant glowing brain hologram on the roof"),
            ("robo_gigante", "Robô Gigante", "Giant Robot", "Robot Gigante", "a GIANT friendly ROBOT statue standing on a platform with glowing eyes"),
            ("cerebro_central", "Cérebro Central", "Central Brain", "Cerebro Central", "a huge CENTRAL BRAIN tower with a glass dome holding a glowing cyber brain"),
        ],
    },
    "nuvens": {
        "title": ("Reino das Nuvens", "Cloud Kingdom", "Reino de las Nubes"), "short": "o reino das nuvens",
        "badge": ("Rei das nuvens", "Construa os 12 negócios do Reino das Nuvens", 150),
        "theme": "magical CLOUD KINGDOM in the sky", "space": False,
        "edges": "The tile is made of fluffy white clouds with golden fences, little rainbows, flowers and floating lanterns at the edges; the roads are light pastel stone.",
        "around": "a soft pastel blue sky full of small fluffy clouds",
        "decor": ("a rainbow fountain", "a garden of giant dandelions"),
        "biz": [
            ("balao_ar", "Passeio de Balão", "Balloon Rides", "Paseo en Globo", "a HOT AIR BALLOON ride station with a colorful striped balloon"),
            ("cafe_nuvem", "Café nas Nuvens", "Cloud Café", "Café en las Nubes", "a cozy CLOUD CAFE with pastel umbrellas and cloud shaped cakes"),
            ("fabrica_chuva", "Fábrica de Chuva", "Rain Factory", "Fábrica de Lluvia", "a funny RAIN FACTORY with a little rain cloud on the roof and watering cans"),
            ("ponte_arcoiris", "Ponte Arco-Íris", "Rainbow Bridge", "Puente Arcoíris", "a RAINBOW BRIDGE gate with a big rainbow arch and golden posts"),
            ("pegasos", "Estábulo de Pégasos", "Pegasus Stable", "Establo de Pegasos", "a PEGASUS STABLE with cute white winged horses and golden roofs"),
            ("farol_estrelas", "Farol das Estrelas", "Star Lighthouse", "Faro de las Estrellas", "a STAR LIGHTHOUSE with a glowing star at the top"),
            ("spa_nuvem", "Spa Nuvem Fofa", "Fluffy Cloud Spa", "Spa Nube Esponjosa", "a relaxing CLOUD SPA with bubbling cloud pools and towels"),
            ("fabrica_raios", "Fábrica de Raios", "Lightning Factory", "Fábrica de Rayos", "a LIGHTNING FACTORY with storm clouds and glowing yellow lightning bolts in jars"),
            ("jardim_suspenso", "Jardim Suspenso", "Floating Garden", "Jardín Flotante", "a FLOATING GARDEN with flowers, waterfalls and small floating islands"),
            ("observatorio_ceu", "Observatório Celeste", "Sky Observatory", "Observatorio Celeste", "a SKY OBSERVATORY with a golden telescope dome and star charts"),
            ("templo_sol", "Templo do Sol", "Sun Temple", "Templo del Sol", "a shining SUN TEMPLE with golden columns and a big smiling sun on top"),
            ("palacio_nuvens", "Palácio das Nuvens", "Cloud Palace", "Palacio de las Nubes", "a magnificent CLOUD PALACE with white and gold towers, rainbows and angels wings decor"),
        ],
    },
}
ORDER = ["egito", "oeste", "medieval", "robos", "nuvens"]
LAST_COST = 56_000_000_000_000_000_000_000  # Palácio do Imperador (último do Império Galáctico)


def nice(v: int) -> int:
    """2 algarismos significativos (como os preços dos mapas 9–20)."""
    s = str(v)
    return int(round(int(s[:3]) / 10)) * 10 ** (len(s) - 2) if len(s) > 2 else v


def prices():
    out = {}
    cost = LAST_COST
    for d in ORDER:
        rows = []
        for i, b in enumerate(MAPS[d]["biz"]):
            cost = cost * 135 // 100 if i == 0 else cost * 115 // 100
            c = nice(cost)
            rows.append((b[0], b[1], c, nice(c * 4 // 100), 720, nice(c * 4)))
        out[d] = rows
    return out
