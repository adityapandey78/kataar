export interface CityEntry {
  /** Where events are, as organizers write it on a ticket. The city's own name alone unless it says. */
  places?: readonly string[];
  /** Other names and spellings that people type. */
  also?: readonly string[];
}

/**
 * Where people go out, by state and union territory. One city is what somebody would travel across for an evening, so Thane belongs to Mumbai.
 * A city that is not here works everywhere too, by the name its organizer wrote.
 */
export const CITIES_BY_STATE: Readonly<Record<string, Readonly<Record<string, CityEntry>>>> = {
  'Andaman and Nicobar': { 'Port Blair': { places: ['Port Blair', 'Havelock'], also: ['Sri Vijaya Puram', 'Swaraj Dweep'] } },
  'Andhra Pradesh': {
    Visakhapatnam: { also: ['Vizag', 'Vishakhapatnam', 'Waltair'] }, Vijayawada: { places: ['Vijayawada', 'Amaravati', 'Guntur'], also: ['Bezawada'] }, Tirupati: { places: ['Tirupati', 'Tirumala'] },
    Rajahmundry: { also: ['Rajamahendravaram'] }, Kakinada: {}, Nellore: {}, Kurnool: {}, Anantapur: {},
  },
  'Arunachal Pradesh': { Itanagar: { places: ['Itanagar', 'Naharlagun'] }, Tawang: {}, Ziro: {} },
  Assam: { Guwahati: { places: ['Guwahati', 'Dispur'], also: ['Gauhati'] }, Dibrugarh: {}, Silchar: {}, Jorhat: { places: ['Jorhat', 'Majuli'] }, Tezpur: {} },
  Bihar: { Patna: {}, Gaya: { places: ['Gaya', 'Bodh Gaya'], also: ['Bodhgaya'] }, Muzaffarpur: {}, Bhagalpur: {}, Darbhanga: {} },
  Chandigarh: { Chandigarh: { places: ['Chandigarh', 'Mohali', 'Panchkula', 'Zirakpur'], also: ['Tricity', 'SAS Nagar'] } },
  Chhattisgarh: { Raipur: { places: ['Raipur', 'Nava Raipur'], also: ['Naya Raipur'] }, Bhilai: { places: ['Bhilai', 'Durg'] }, Bilaspur: {}, Jagdalpur: {} },
  'Dadra, Daman and Diu': { Daman: {}, Diu: {}, Silvassa: {} },
  Delhi: { 'Delhi NCR': { places: ['Delhi', 'New Delhi', 'Gurugram', 'Gurgaon', 'Noida', 'Greater Noida', 'Ghaziabad', 'Faridabad'], also: ['NCR', 'Dilli'] } },
  Goa: { Goa: { places: ['Goa', 'Panaji', 'Margao', 'Mapusa', 'Vasco da Gama', 'Anjuna', 'Calangute', 'Candolim', 'Vagator', 'Arambol'], also: ['Panjim', 'Madgaon'] } },
  Gujarat: {
    Ahmedabad: { places: ['Ahmedabad', 'Gandhinagar'], also: ['Amdavad', 'Ahmadabad'] }, Surat: {}, Vadodara: { also: ['Baroda'] }, Rajkot: {}, Bhavnagar: {}, Jamnagar: {}, Junagadh: {}, Anand: {},
    Bhuj: { places: ['Bhuj', 'Kutch'], also: ['Kachchh', 'Rann of Kutch', 'Dhordo'] }, Dwarka: {},
  },
  Haryana: { Karnal: {}, Panipat: {}, Rohtak: {}, Hisar: {}, Ambala: {}, Kurukshetra: {} },
  'Himachal Pradesh': { Shimla: { also: ['Simla'] }, Manali: { places: ['Manali', 'Kullu'] }, Dharamshala: { places: ['Dharamshala', 'McLeod Ganj'], also: ['Dharamsala', 'McLeodganj'] }, Kasol: {}, Bir: { also: ['Bir Billing'] }, Spiti: { also: ['Kaza'] }, Solan: { places: ['Solan', 'Kasauli'] } },
  'Jammu and Kashmir': { Srinagar: {}, Jammu: {}, Gulmarg: {}, Pahalgam: {} },
  Jharkhand: { Ranchi: {}, Jamshedpur: { also: ['Tatanagar'] }, Dhanbad: {}, Bokaro: {}, Deoghar: {} },
  Karnataka: {
    Bengaluru: { also: ['Bangalore', 'Blr'] }, Mysuru: { also: ['Mysore'] }, Mangaluru: { also: ['Mangalore'] }, Hubballi: { places: ['Hubballi', 'Dharwad'], also: ['Hubli'] }, Belagavi: { also: ['Belgaum'] },
    Hampi: { places: ['Hampi', 'Hosapete'], also: ['Hospet'] }, Udupi: { places: ['Udupi', 'Manipal'] }, Gokarna: {}, Kodagu: { places: ['Kodagu', 'Madikeri'], also: ['Coorg'] }, Chikkamagaluru: { also: ['Chikmagalur'] }, Shivamogga: { also: ['Shimoga'] },
    Kalaburagi: { also: ['Gulbarga'] }, Davanagere: { also: ['Davangere'] },
  },
  Kerala: {
    Kochi: { places: ['Kochi', 'Ernakulam'], also: ['Cochin'] }, Thiruvananthapuram: { places: ['Thiruvananthapuram', 'Kovalam'], also: ['Trivandrum'] }, Kozhikode: { also: ['Calicut'] }, Thrissur: { also: ['Trichur'] },
    Alappuzha: { also: ['Alleppey'] }, Kollam: { also: ['Quilon'] }, Kannur: { also: ['Cannanore'] }, Kottayam: {}, Palakkad: { also: ['Palghat'] }, Wayanad: { places: ['Wayanad', 'Kalpetta'] }, Munnar: {}, Varkala: {}, Malappuram: {},
  },
  Ladakh: { Leh: {}, Kargil: {} },
  Lakshadweep: { Kavaratti: { places: ['Kavaratti', 'Agatti'] } },
  'Madhya Pradesh': { Indore: {}, Bhopal: {}, Gwalior: {}, Jabalpur: {}, Ujjain: {}, Khajuraho: {}, Orchha: {} },
  Maharashtra: {
    Mumbai: { places: ['Mumbai', 'Navi Mumbai', 'Thane', 'Kalyan', 'Vasai', 'Panvel', 'Mira Road'], also: ['Bombay', 'New Bombay'] }, Pune: { places: ['Pune', 'Pimpri-Chinchwad'], also: ['Poona', 'Pimpri Chinchwad', 'Chinchwad'] },
    Nagpur: {}, Nashik: { also: ['Nasik'] }, 'Chhatrapati Sambhajinagar': { also: ['Aurangabad', 'Sambhajinagar'] }, Kolhapur: {}, Solapur: { also: ['Sholapur'] }, Lonavala: { places: ['Lonavala', 'Khandala'] }, Alibaug: { also: ['Alibag'] },
    Mahabaleshwar: { places: ['Mahabaleshwar', 'Panchgani'] }, Satara: {}, Sangli: {}, Amravati: {}, Ratnagiri: {}, Karjat: { places: ['Karjat', 'Matheran'] },
  },
  Manipur: { Imphal: {} },
  Meghalaya: { Shillong: {}, Cherrapunji: { also: ['Sohra'] }, Tura: {} },
  Mizoram: { Aizawl: {} },
  Nagaland: { Kohima: { places: ['Kohima', 'Kisama'] }, Dimapur: {} },
  Odisha: { Bhubaneswar: { also: ['Bhubaneshwar'] }, Cuttack: {}, Puri: { places: ['Puri', 'Konark'] }, Rourkela: {}, Sambalpur: {} },
  Puducherry: { Puducherry: { places: ['Puducherry', 'Auroville'], also: ['Pondicherry', 'Pondy'] } },
  Punjab: { Amritsar: {}, Ludhiana: {}, Jalandhar: { also: ['Jullundur'] }, Patiala: {}, Bathinda: { also: ['Bhatinda'] }, 'Anandpur Sahib': {} },
  Rajasthan: { Jaipur: {}, Udaipur: {}, Jodhpur: {}, Jaisalmer: {}, Pushkar: { places: ['Pushkar', 'Ajmer'] }, Kota: {}, Bikaner: {}, 'Mount Abu': {}, Alwar: {}, 'Sawai Madhopur': { also: ['Ranthambore'] } },
  Sikkim: { Gangtok: {}, Pelling: {} },
  'Tamil Nadu': {
    Chennai: { places: ['Chennai', 'Tambaram', 'Mamallapuram'], also: ['Madras', 'Mahabalipuram'] }, Coimbatore: { also: ['Kovai'] }, Madurai: {}, Tiruchirappalli: { also: ['Trichy', 'Tiruchi'] }, Salem: {}, Tirunelveli: {}, Vellore: {}, Erode: {},
    Thanjavur: { also: ['Tanjore'] }, Kodaikanal: {}, Ooty: { also: ['Udhagamandalam', 'Udagamandalam'] }, Kanyakumari: { places: ['Kanyakumari', 'Nagercoil'], also: ['Cape Comorin'] }, Rameswaram: {}, Tiruppur: { also: ['Tirupur'] },
  },
  Telangana: { Hyderabad: { places: ['Hyderabad', 'Secunderabad'], also: ['Hyd', 'Cyberabad'] }, Warangal: { places: ['Warangal', 'Hanamkonda'] }, Nizamabad: {}, Karimnagar: {}, Khammam: {} },
  Tripura: { Agartala: {} },
  'Uttar Pradesh': {
    Lucknow: {}, Varanasi: { also: ['Banaras', 'Benares', 'Kashi'] }, Agra: {}, Kanpur: { also: ['Cawnpore'] }, Prayagraj: { also: ['Allahabad'] }, Ayodhya: { places: ['Ayodhya', 'Faizabad'] }, Mathura: { places: ['Mathura', 'Vrindavan'] },
    Meerut: {}, Bareilly: {}, Gorakhpur: {}, Aligarh: {}, Jhansi: {}, Moradabad: {},
  },
  Uttarakhand: { Dehradun: { places: ['Dehradun', 'Mussoorie'] }, Rishikesh: { places: ['Rishikesh', 'Haridwar'], also: ['Hardwar'] }, Nainital: { places: ['Nainital', 'Bhimtal'] }, Haldwani: {}, Almora: {}, 'Jim Corbett': { places: ['Jim Corbett', 'Ramnagar'] }, Auli: {} },
  'West Bengal': { Kolkata: { places: ['Kolkata', 'Howrah', 'Salt Lake', 'New Town'], also: ['Calcutta', 'Bidhannagar'] }, Siliguri: {}, Darjeeling: { places: ['Darjeeling', 'Kurseong'] }, Kalimpong: {}, Santiniketan: { places: ['Santiniketan', 'Bolpur'], also: ['Shantiniketan'] }, Durgapur: { places: ['Durgapur', 'Asansol'] }, Digha: {} },
};
