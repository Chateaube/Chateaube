// ============================================================
//  ACTUALITÉS DU SITE — c'est le seul fichier à modifier.
//
//  Pour publier un article : copiez un bloc { ... }, collez-le
//  EN HAUT de la liste (le plus récent d'abord), puis changez
//  le texte entre guillemets. Gardez la virgule après la }.
//
//  date      : AAAA-MM-JJ (ex. 2026-12-04), ou AAAA-MM si le jour
//              n'est pas connu (affiché « octobre 2026 »)
//  categorie : "Vie de l'école", "Information", "Examens",
//              "Orientation", "Sortie" (ou autre texte court)
//  etab      : "Tananarive", "Tamatave" ou "Les deux"
//  image     : nom de la photo dans le dossier images, ou ""
//  lien      : adresse de la publication Facebook, ou ""
//  N'utilisez pas de guillemets " dans vos textes : mettez « » à la place.
// ============================================================

const ACTUALITES = [
  {
    date: "2026-12-04",
    categorie: "Vie de l'école",
    etab: "Tamatave",
    titre: "À Tamatave, les classes se mettent aux couleurs des fêtes",
    texte: "Une belle idée de nos élèves, portée par le BDE. Bravo à eux pour leur créativité et leur engagement ! Rendez-vous bientôt pour découvrir la classe gagnante.",
    // Photo : Annie Spratt sur Unsplash (licence Unsplash, libre de droits) — à remplacer par une vraie photo de la déco
    image: "decoration-classes-2026.jpg",
    lien: "https://web.facebook.com/ChateaubriandTamatave/posts/pfbid02z9ktdmF5RB4ub7eem7VjQVhh1YWtbpUUdwBstd9uqa62boe3seF1TQi1wqgJx455l"
  },
  {
    date: "2026-10-16",
    categorie: "Vie de l'école",
    etab: "Tamatave",
    titre: "Octobre rose à Tamatave : tous en rose !",
    texte: "Le vendredi 16 octobre, avant les vacances, élèves, professeurs et toute l'équipe étaient invités à venir habillés en rose pour soutenir la lutte contre le cancer du sein et rappeler l'importance du dépistage.",
    image: "octobre-rose-2026.png",
    lien: ""
  },
  {
    date: "2026-10-07",
    categorie: "Information",
    etab: "Tamatave",
    titre: "Réunions d'information examens et orientation à Tamatave",
    texte: "Les 7, 8 et 9 octobre, les familles des classes de Terminale, de 1re et de 3e ont été reçues pour parler examens et orientation : Bac, Parcoursup, Campus France, épreuves anticipées, brevet et stage. Merci aux parents pour leur présence.",
    image: "reunions-octobre-2026.png",
    lien: ""
  },
  {
    date: "2026-09",
    categorie: "Vie de l'école",
    etab: "Les deux",
    titre: "C'est la rentrée !",
    texte: "Une nouvelle année scolaire commence à Tananarive et à Tamatave. Bienvenue à tous nos élèves, nouveaux comme anciens, et à leurs familles : toute l'équipe est heureuse de vous retrouver pour 2026-2027.",
    image: "rentree-2026.png",
    lien: ""
  }
];
