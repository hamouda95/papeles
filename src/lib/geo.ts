// Géographie de Papeles : tous les pays d'Europe et d'Afrique, avec leurs
// principales villes (préfectures, wilayas, gouvernorats, villes à aéroport
// ou à port). Un trajet relie toujours l'Europe et l'Afrique.
// Format : [code ISO, nom français, continent, villes séparées par « | »]

export type Continent = 'EU' | 'AF';
export type Country = { code: string; name: string; continent: Continent };
export type City = { name: string; country: string };

const RAW: [string, string, Continent, string][] = [
  // ---------------------------------------------------------------- Europe
  ['FR', 'France', 'EU',
    'Paris|Marseille|Lyon|Toulouse|Nice|Nantes|Montpellier|Strasbourg|Bordeaux|Lille|Rennes|Reims|Toulon|Saint-Étienne|Le Havre|Grenoble|Dijon|Angers|Nîmes|Villeurbanne|Clermont-Ferrand|Le Mans|Aix-en-Provence|Brest|Tours|Amiens|Limoges|Annecy|Perpignan|Metz|Besançon|Orléans|Rouen|Mulhouse|Caen|Nancy|Argenteuil|Saint-Denis|Montreuil|Roubaix|Tourcoing|Avignon|Poitiers|Pau|La Rochelle|Calais|Cannes|Antibes|Béziers|Colmar|Bourges|Ajaccio|Bastia|Valence|Chambéry|Troyes|Lorient|Niort|Sète|Bayonne|Créteil|Nanterre|Vitry-sur-Seine|Aubervilliers|Saint-Nazaire|Vénissieux|Évry|Cergy|Beauvais|Chartres|Quimper|Vannes|Tarbes|Carcassonne|Narbonne|Toulon|Fréjus|Hyères|Martigues|Châlons-en-Champagne|Charleville-Mézières|Belfort|Montbéliard|Thionville|Dunkerque|Boulogne-sur-Mer|Arras|Douai|Valenciennes|Laval|Saint-Malo|Cholet|Angoulême|Agen|Albi|Montauban|Rodez|Mâcon|Chalon-sur-Saône|Nevers|Auxerre|Vichy|Saint-Quentin|Compiègne|Melun|Meaux|Versailles|Saint-Ouen|Bobigny|Mantes-la-Jolie|Évreux|Cherbourg|Alençon|Brive-la-Gaillarde|Périgueux|Mont-de-Marsan|Gap|Digne-les-Bains|Arles|Salon-de-Provence|Istres|Aubagne|Saint-Brieuc|Épinal|Bar-le-Duc|Lens|Maubeuge|Châteauroux|Blois|Vierzon|Montluçon|Le Puy-en-Velay|Aurillac|Cahors|Foix|Auch|Mende|Privas|Bourg-en-Bresse|Lons-le-Saunier|Vesoul|Chaumont|Saint-Dizier|Pointe-à-Pitre|Fort-de-France|Cayenne|Saint-Pierre (La Réunion)|Mamoudzou'],
  ['BE', 'Belgique', 'EU', 'Bruxelles|Anvers|Gand|Charleroi|Liège|Bruges|Namur|Louvain|Mons|Malines|Ostende|Hasselt|Verviers|Molenbeek|Schaerbeek|Anderlecht'],
  ['LU', 'Luxembourg', 'EU', 'Luxembourg|Esch-sur-Alzette|Differdange'],
  ['NL', 'Pays-Bas', 'EU', 'Amsterdam|Rotterdam|La Haye|Utrecht|Eindhoven|Tilburg|Groningue|Almere|Breda|Nimègue|Arnhem|Maastricht'],
  ['DE', 'Allemagne', 'EU', 'Berlin|Hambourg|Munich|Cologne|Francfort|Stuttgart|Düsseldorf|Dortmund|Essen|Leipzig|Brême|Dresde|Hanovre|Nuremberg|Duisbourg|Bochum|Bonn|Mannheim|Karlsruhe|Wiesbaden|Fribourg-en-Brisgau|Sarrebruck|Aix-la-Chapelle|Kiel|Mayence'],
  ['CH', 'Suisse', 'EU', 'Zurich|Genève|Bâle|Lausanne|Berne|Winterthour|Lucerne|Saint-Gall|Lugano|Bienne|Fribourg|Neuchâtel|Sion'],
  ['AT', 'Autriche', 'EU', 'Vienne|Graz|Linz|Salzbourg|Innsbruck|Klagenfurt'],
  ['IT', 'Italie', 'EU', 'Rome|Milan|Naples|Turin|Palerme|Gênes|Bologne|Florence|Bari|Catane|Venise|Vérone|Messine|Padoue|Trieste|Brescia|Parme|Tarente|Prato|Modène|Reggio de Calabre|Pérouse|Livourne|Cagliari|Bergame|Trapani|Ancône|Pise'],
  ['ES', 'Espagne', 'EU', 'Madrid|Barcelone|Valence|Séville|Saragosse|Malaga|Murcie|Palma|Las Palmas|Bilbao|Alicante|Cordoue|Valladolid|Vigo|Gijón|Grenade|Almería|Algésiras|Tarifa|Ceuta|Melilla|Saint-Sébastien|Pampelune|Santander|Tarragone|Gérone|Lérida|Castellón|Carthagène|Elche|Cadix|Huelva|Jaén|Tolède|Salamanque|Santa Cruz de Tenerife|Ibiza'],
  ['PT', 'Portugal', 'EU', 'Lisbonne|Porto|Braga|Coimbra|Funchal|Faro|Setúbal|Aveiro|Évora'],
  ['GB', 'Royaume-Uni', 'EU', 'Londres|Birmingham|Manchester|Glasgow|Liverpool|Leeds|Édimbourg|Bristol|Sheffield|Newcastle|Cardiff|Belfast|Leicester|Nottingham|Southampton|Brighton|Oxford|Cambridge|Bradford|Coventry|Luton'],
  ['IE', 'Irlande', 'EU', 'Dublin|Cork|Limerick|Galway|Waterford'],
  ['DK', 'Danemark', 'EU', 'Copenhague|Aarhus|Odense|Aalborg'],
  ['NO', 'Norvège', 'EU', 'Oslo|Bergen|Trondheim|Stavanger|Tromsø'],
  ['SE', 'Suède', 'EU', 'Stockholm|Göteborg|Malmö|Uppsala|Västerås|Örebro|Linköping'],
  ['FI', 'Finlande', 'EU', 'Helsinki|Espoo|Tampere|Turku|Oulu'],
  ['IS', 'Islande', 'EU', 'Reykjavik|Akureyri'],
  ['PL', 'Pologne', 'EU', 'Varsovie|Cracovie|Łódź|Wrocław|Poznań|Gdańsk|Szczecin|Lublin|Katowice|Bydgoszcz'],
  ['CZ', 'Tchéquie', 'EU', 'Prague|Brno|Ostrava|Plzeň'],
  ['SK', 'Slovaquie', 'EU', 'Bratislava|Košice|Žilina'],
  ['HU', 'Hongrie', 'EU', 'Budapest|Debrecen|Szeged|Miskolc|Pécs'],
  ['SI', 'Slovénie', 'EU', 'Ljubljana|Maribor'],
  ['HR', 'Croatie', 'EU', 'Zagreb|Split|Rijeka|Osijek|Dubrovnik|Zadar'],
  ['BA', 'Bosnie-Herzégovine', 'EU', 'Sarajevo|Banja Luka|Mostar|Tuzla'],
  ['RS', 'Serbie', 'EU', 'Belgrade|Novi Sad|Niš|Kragujevac'],
  ['ME', 'Monténégro', 'EU', 'Podgorica|Bar|Budva'],
  ['XK', 'Kosovo', 'EU', 'Pristina|Prizren|Mitrovica'],
  ['MK', 'Macédoine du Nord', 'EU', 'Skopje|Bitola|Ohrid'],
  ['AL', 'Albanie', 'EU', 'Tirana|Durrës|Vlora|Shkodër'],
  ['GR', 'Grèce', 'EU', 'Athènes|Thessalonique|Patras|Héraklion|Le Pirée|Larissa|Rhodes'],
  ['BG', 'Bulgarie', 'EU', 'Sofia|Plovdiv|Varna|Bourgas|Roussé'],
  ['RO', 'Roumanie', 'EU', 'Bucarest|Cluj-Napoca|Timișoara|Iași|Constanța|Craiova|Brașov|Galați'],
  ['MD', 'Moldavie', 'EU', 'Chișinău|Bălți'],
  ['UA', 'Ukraine', 'EU', 'Kyiv|Kharkiv|Odessa|Dnipro|Lviv|Zaporijjia'],
  ['BY', 'Biélorussie', 'EU', 'Minsk|Gomel|Brest (Biélorussie)'],
  ['LT', 'Lituanie', 'EU', 'Vilnius|Kaunas|Klaipėda'],
  ['LV', 'Lettonie', 'EU', 'Riga|Daugavpils'],
  ['EE', 'Estonie', 'EU', 'Tallinn|Tartu'],
  ['MT', 'Malte', 'EU', 'La Valette|Birkirkara|Sliema'],
  ['CY', 'Chypre', 'EU', 'Nicosie|Limassol|Larnaca|Paphos'],
  ['TR', 'Turquie', 'EU', 'Istanbul|Ankara|Izmir|Bursa|Antalya|Adana|Konya|Gaziantep|Edirne'],
  ['AD', 'Andorre', 'EU', 'Andorre-la-Vieille'],
  ['MC', 'Monaco', 'EU', 'Monaco'],
  ['SM', 'Saint-Marin', 'EU', 'Saint-Marin'],
  ['LI', 'Liechtenstein', 'EU', 'Vaduz'],
  ['VA', 'Vatican', 'EU', 'Vatican'],

  // ---------------------------------------------------------------- Afrique
  ['DZ', 'Algérie', 'AF',
    'Alger|Oran|Constantine|Annaba|Blida|Batna|Sétif|Djelfa|Sidi Bel Abbès|Biskra|Tébessa|Tiaret|Béjaïa|Tlemcen|Ouargla|Béchar|Mostaganem|Bordj Bou Arreridj|Chlef|Skikda|Souk Ahras|Médéa|Tizi Ouzou|El Oued|Ghardaïa|Jijel|Guelma|Mascara|Relizane|Laghouat|M\'Sila|Khenchela|Oum El Bouaghi|Bouira|Boumerdès|Tipaza|Aïn Defla|Tissemsilt|Saïda|Naâma|El Bayadh|Adrar|Tamanrasset|Illizi|Tindouf|Mila|El Tarf|Aïn Témouchent|Ghazaouet|Bou Saâda|Touggourt|Timimoun|In Salah|Djanet|Hassi Messaoud|Arzew|Cherchell|Kouba|Bab El Oued|El Harrach|Rouïba|Dar El Beïda'],
  ['MA', 'Maroc', 'AF',
    'Casablanca|Rabat|Fès|Marrakech|Tanger|Agadir|Meknès|Oujda|Kénitra|Tétouan|Safi|Mohammédia|Khouribga|El Jadida|Béni Mellal|Nador|Taza|Settat|Berrechid|Khémisset|Inezgane|Ksar El Kébir|Larache|Guelmim|Khénifra|Berkane|Taourirt|Sidi Slimane|Errachidia|Ouarzazate|Essaouira|Al Hoceïma|Laâyoune|Dakhla|Tiznit|Taroudant|Ifrane|Chefchaouen|Salé|Témara|Fnideq|Martil|Midelt|Zagora|Driouch|Tinghir|Sidi Kacem|Youssoufia|Fquih Ben Salah|Azrou|Ben Guerir|Asilah'],
  ['TN', 'Tunisie', 'AF',
    'Tunis|Sfax|Sousse|Kairouan|Bizerte|Gabès|Ariana|Gafsa|Monastir|Ben Arous|Kasserine|Médenine|Nabeul|Tataouine|Béja|Jendouba|Mahdia|Sidi Bouzid|Kef|Tozeur|Siliana|Kébili|Zaghouan|Manouba|Djerba|Hammamet|Enfidha|Zarzis|La Marsa|La Goulette|Carthage|Le Bardo|Ksar Hellal|Moknine|Msaken|Hammam-Lif|Hammam Sousse|Kélibia|Korba|Menzel Bourguiba|Tabarka|Douz|Nefta|Métlaoui|El Jem|Teboulba|Jemmal|Sbeïtla|Ben Gardane|Houmt Souk|Midoun|Port El Kantaoui|Skanès|Grombalia|Soliman|Mateur|Ras Jebel|Menzel Temime|Chebba|Ksour Essef|Bekalta'],
  ['LY', 'Libye', 'AF', 'Tripoli|Benghazi|Misrata|Tobrouk|Sebha|Zaouïa|Syrte|Derna'],
  ['EG', 'Égypte', 'AF', 'Le Caire|Alexandrie|Gizeh|Port-Saïd|Suez|Louxor|Assouan|Hurghada|Charm el-Cheikh|Mansourah|Tanta|Ismaïlia|Damiette|Fayoum|Minya|Assiout|Sohag|Marsa Alam'],
  ['SD', 'Soudan', 'AF', 'Khartoum|Omdurman|Port-Soudan|Kassala|El Obeid|Wad Madani'],
  ['SS', 'Soudan du Sud', 'AF', 'Djouba|Wau|Malakal'],
  ['MR', 'Mauritanie', 'AF', 'Nouakchott|Nouadhibou|Kiffa|Rosso|Kaédi|Zouérate|Atar'],
  ['SN', 'Sénégal', 'AF', 'Dakar|Touba|Thiès|Saint-Louis|Kaolack|Ziguinchor|Mbour|Rufisque|Diourbel|Louga|Tambacounda|Kolda|Matam|Fatick|Kédougou|Sédhiou|Saly|Pikine|Guédiawaye'],
  ['GM', 'Gambie', 'AF', 'Banjul|Serekunda|Brikama'],
  ['GW', 'Guinée-Bissau', 'AF', 'Bissau|Bafatá|Gabú'],
  ['GN', 'Guinée', 'AF', 'Conakry|Nzérékoré|Kankan|Kindia|Labé|Boké|Mamou|Siguiri|Kissidougou|Faranah'],
  ['SL', 'Sierra Leone', 'AF', 'Freetown|Bo|Kenema|Makeni'],
  ['LR', 'Liberia', 'AF', 'Monrovia|Gbarnga|Buchanan'],
  ['CI', "Côte d'Ivoire", 'AF', 'Abidjan|Bouaké|Yamoussoukro|Daloa|San-Pédro|Korhogo|Man|Gagnoa|Divo|Abengourou|Grand-Bassam|Odienné|Séguéla|Bondoukou|Cocody|Yopougon|Abobo'],
  ['ML', 'Mali', 'AF', 'Bamako|Sikasso|Ségou|Mopti|Kayes|Koutiala|Gao|Tombouctou|Kati|San|Kidal|Nioro du Sahel|Kita'],
  ['BF', 'Burkina Faso', 'AF', 'Ouagadougou|Bobo-Dioulasso|Koudougou|Ouahigouya|Banfora|Kaya|Dédougou|Fada N\'Gourma|Tenkodogo'],
  ['NE', 'Niger', 'AF', 'Niamey|Zinder|Maradi|Agadez|Tahoua|Dosso|Diffa|Tillabéri|Arlit'],
  ['GH', 'Ghana', 'AF', 'Accra|Kumasi|Tamale|Takoradi|Cape Coast|Tema|Sunyani|Ho'],
  ['TG', 'Togo', 'AF', 'Lomé|Sokodé|Kara|Kpalimé|Atakpamé|Dapaong|Tsévié|Aného'],
  ['BJ', 'Bénin', 'AF', 'Cotonou|Porto-Novo|Parakou|Abomey-Calavi|Djougou|Bohicon|Abomey|Natitingou|Lokossa|Ouidah'],
  ['NG', 'Nigeria', 'AF', 'Lagos|Abuja|Kano|Ibadan|Port Harcourt|Benin City|Kaduna|Enugu|Jos|Ilorin|Abeokuta|Onitsha|Warri|Calabar|Sokoto|Maiduguri|Owerri|Uyo'],
  ['CV', 'Cap-Vert', 'AF', 'Praia|Mindelo|Santa Maria|Assomada'],
  ['CM', 'Cameroun', 'AF', 'Douala|Yaoundé|Garoua|Bamenda|Bafoussam|Maroua|Ngaoundéré|Bertoua|Kribi|Limbé|Buéa|Ebolowa|Kumba|Nkongsamba|Dschang|Edéa'],
  ['TD', 'Tchad', 'AF', "N'Djamena|Moundou|Sarh|Abéché|Kélo|Am Timan"],
  ['CF', 'Centrafrique', 'AF', 'Bangui|Bimbo|Berbérati|Bambari|Bouar'],
  ['GA', 'Gabon', 'AF', 'Libreville|Port-Gentil|Franceville|Oyem|Moanda|Lambaréné'],
  ['GQ', 'Guinée équatoriale', 'AF', 'Malabo|Bata|Ebebiyín'],
  ['CG', 'Congo', 'AF', 'Brazzaville|Pointe-Noire|Dolisie|Nkayi|Owando|Ouesso'],
  ['CD', 'République démocratique du Congo', 'AF', 'Kinshasa|Lubumbashi|Mbuji-Mayi|Kananga|Kisangani|Bukavu|Goma|Kolwezi|Likasi|Matadi|Mbandaka|Kikwit|Uvira|Butembo|Bunia|Boma'],
  ['ST', 'Sao Tomé-et-Principe', 'AF', 'São Tomé|Santo António'],
  ['AO', 'Angola', 'AF', 'Luanda|Huambo|Lobito|Benguela|Lubango|Cabinda|Malanje|Namibe'],
  ['ET', 'Éthiopie', 'AF', 'Addis-Abeba|Dire Dawa|Mekele|Gondar|Bahir Dar|Hawassa|Adama|Jimma|Harar'],
  ['ER', 'Érythrée', 'AF', 'Asmara|Massaoua|Keren|Assab'],
  ['DJ', 'Djibouti', 'AF', 'Djibouti|Ali Sabieh|Tadjourah|Dikhil|Obock'],
  ['SO', 'Somalie', 'AF', 'Mogadiscio|Hargeisa|Bosaso|Kismayo|Berbera|Baidoa'],
  ['KE', 'Kenya', 'AF', 'Nairobi|Mombasa|Kisumu|Nakuru|Eldoret|Malindi|Thika'],
  ['UG', 'Ouganda', 'AF', 'Kampala|Entebbe|Gulu|Mbarara|Jinja|Lira'],
  ['RW', 'Rwanda', 'AF', 'Kigali|Butare|Gisenyi|Ruhengeri'],
  ['BI', 'Burundi', 'AF', 'Gitega|Bujumbura|Ngozi'],
  ['TZ', 'Tanzanie', 'AF', 'Dar es Salaam|Dodoma|Arusha|Mwanza|Zanzibar|Mbeya|Moshi|Tanga'],
  ['MZ', 'Mozambique', 'AF', 'Maputo|Matola|Beira|Nampula|Pemba|Quelimane|Tete'],
  ['MW', 'Malawi', 'AF', 'Lilongwe|Blantyre|Mzuzu|Zomba'],
  ['ZM', 'Zambie', 'AF', 'Lusaka|Ndola|Kitwe|Livingstone|Kabwe'],
  ['ZW', 'Zimbabwe', 'AF', 'Harare|Bulawayo|Mutare|Gweru|Victoria Falls'],
  ['NA', 'Namibie', 'AF', 'Windhoek|Walvis Bay|Swakopmund|Oshakati'],
  ['BW', 'Botswana', 'AF', 'Gaborone|Francistown|Maun'],
  ['ZA', 'Afrique du Sud', 'AF', 'Johannesburg|Le Cap|Durban|Pretoria|Port Elizabeth|Bloemfontein|East London|Soweto|Pietermaritzburg|Polokwane|Nelspruit|Kimberley'],
  ['LS', 'Lesotho', 'AF', 'Maseru|Teyateyaneng'],
  ['SZ', 'Eswatini', 'AF', 'Mbabane|Manzini'],
  ['MG', 'Madagascar', 'AF', 'Antananarivo|Toamasina|Antsirabe|Mahajanga|Fianarantsoa|Toliara|Antsiranana|Nosy Be|Fort-Dauphin|Sainte-Marie'],
  ['KM', 'Comores', 'AF', 'Moroni|Mutsamudu|Fomboni|Mitsamiouli'],
  ['MU', 'Maurice', 'AF', 'Port-Louis|Curepipe|Quatre Bornes|Vacoas|Rose-Hill|Mahébourg'],
  ['SC', 'Seychelles', 'AF', 'Victoria|Praslin|La Digue'],
];

export const COUNTRY_LIST: Country[] = RAW.map(([code, name, continent]) => ({ code, name, continent }));
const BY_NAME = new Map(COUNTRY_LIST.map((c) => [c.name, c]));

// Une ville peut apparaître deux fois dans les listes (ex. Toulon) : on dédoublonne
export const CITY_LIST: City[] = RAW.flatMap(([, country, , cities]) =>
  [...new Set(cities.split('|'))].map((name) => ({ name, country })),
);

export const continentOf = (country: string | null | undefined): Continent | null =>
  (country && BY_NAME.get(country)?.continent) || null;

export const isKnownCountry = (country: string | null | undefined) => !!country && BY_NAME.has(country);

// Drapeau emoji à partir du code ISO (deux lettres régionales)
export function flagEmoji(country: string | null | undefined) {
  const code = country ? BY_NAME.get(country)?.code : null;
  if (!code || code === 'XK') return code === 'XK' ? '🇽🇰' : '';
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
