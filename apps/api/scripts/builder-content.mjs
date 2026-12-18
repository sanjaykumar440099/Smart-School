import { blank } from '../dist/website/registry.js';
import { createHash } from 'node:crypto';
export function key(value) {
  const s = createHash('sha256').update(value).digest('hex');
  return [
    s.slice(0, 8),
    s.slice(8, 12),
    '4' + s.slice(13, 16),
    '8' + s.slice(17, 20),
    s.slice(20, 32),
  ].join('-');
}
export function fixture(index, name, schoolId) {
  const site = blank(name),
    l = site.lists;
  const image = (n) => key(schoolId + 'media' + n);
  const add = (group, title, titleHi, extra = {}) =>
    l[group].push({
      id: group + '-' + l[group].length,
      title,
      titleHi,
      active: '1',
      public: '1',
      ...extra,
    });
  Object.assign(site.settings, {
    tagline: 'Curiosity, courage, compassion',
    taglineHi: 'जिज्ञासा, साहस, करुणा',
    email: 'office@' + schoolId.slice(0, 8) + '.example.test',
    phone: '+91 00000 12345',
    address: 'School Road, Lucknow',
    addressHi: 'स्कूल रोड, लखनऊ',
    about: name + ' welcomes families to our learning community.',
    aboutHi: name + ' के शिक्षण समुदाय में आपका स्वागत है।',
    copyright: '© ' + new Date().getFullYear() + ' ' + name,
    announcement: 'Admissions open • Book a campus visit',
    announcementHi: 'प्रवेश खुले हैं • परिसर भ्रमण के लिए संपर्क करें',
    seoTitle: name,
    seoDescription: 'Explore programmes and admissions at ' + name,
    columns: '3',
    footerHeading: 'Explore',
    footerHeadingHi: 'जानें',
  });
  const titles = [
      'A world of possibilities',
      'Learning beyond books',
      'Young minds at work',
      'Raise your game',
      'Art in every classroom',
    ],
    hindi = [
      'संभावनाओं की दुनिया',
      'किताबों से आगे',
      'नन्हे वैज्ञानिक',
      'खेल के मैदान में',
      'हर कक्षा में कला',
    ];
  const start = [
    'Learning with purpose',
    'An education without borders',
    'Little steps, big discoveries',
    'Imagine. Build. Discover.',
    'Where learning takes root',
  ][index];
  for (let i = 0; i < 5; i++) {
    add('banners', i ? titles[i] : start, hindi[i], {
      image: image(i),
      alt: titles[i],
      subtitle: name,
      buttonText: 'Explore admissions',
      buttonTextHi: 'प्रवेश जानें',
      url: '#admissions',
      opacity: '45',
      align: 'left',
      textColor: '#ffffff',
      overlay: '#091b33',
    });
    add('albums', titles[i], hindi[i], { cover: image(5 + i * 6) });
    for (let j = 0; j < 6; j++)
      add('media', titles[i] + ' ' + (j + 1), hindi[i] + ' ' + (j + 1), {
        image: image(5 + i * 6 + j),
        album: 'albums-' + i,
        alt: titles[i],
      });
    add(
      'testimonials',
      ['Anita Gupta', 'Pawan Rao', 'Neelam Singh', 'Anand Jain', 'Mira Kapoor'][
        i
      ],
      'अभिभावक ' + (i + 1),
      {
        description:
          'Our child loves the ' +
          [
            'reading circle',
            'science lab',
            'football club',
            'music room',
            'garden',
          ][i] +
          '.',
        descriptionHi: 'हमारे बच्चे को विद्यालय की गतिविधियाँ बहुत पसंद हैं।',
      },
    );
    add(
      'achievements',
      [
        'Science Olympiad',
        'Debate champions',
        'District athletics',
        'Robotics showcase',
        'Art festival',
      ][i],
      [
        'विज्ञान ओलंपियाड',
        'वाद-विवाद',
        'जिला खेल',
        'रोबोटिक्स प्रदर्शनी',
        'कला उत्सव',
      ][i],
      {
        description: 'Students of ' + name + ' received district recognition.',
        descriptionHi: 'विद्यार्थियों को जिला स्तर पर सम्मान मिला।',
      },
    );
    add(
      'downloads',
      ['Prospectus', 'Book list', 'Bus routes', 'Term dates', 'Uniform guide'][
        i
      ],
      ['विवरणिका', 'पुस्तक सूची', 'बस मार्ग', 'सत्र तिथियाँ', 'गणवेश'][i],
      { document: image(35 + i) },
    );
  }
  const en = [
      'Our story',
      'Vision and mission',
      'Primary school',
      'Middle school',
      'Admissions guide',
      'Scholarships',
      'Library',
      'Sports',
      'Student council',
      'School calendar',
    ],
    hi = [
      'हमारा इतिहास',
      'दृष्टि और लक्ष्य',
      'प्राथमिक विद्यालय',
      'माध्यमिक विद्यालय',
      'प्रवेश प्रक्रिया',
      'छात्रवृत्ति',
      'पुस्तकालय',
      'खेल',
      'छात्र परिषद',
      'विद्यालय कैलेंडर',
    ];
  const date = (days) =>
    new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const names = [
    'Priya Sharma',
    'Kunal Joshi',
    'Anita Rao',
    'Suman Jain',
    'Arun Das',
    'Meera Singh',
    'Maya Nair',
    'Ritika Sen',
    'Asha Malik',
    'Anil Kumar',
  ];
  const events = [
    'Science exhibition',
    'Open house',
    'Athletics meet',
    'Tree planting',
    'Robotics workshop',
    'Drama festival',
    'Book fair',
    'Music recital',
    'Debate finals',
    'Art exhibition',
  ];
  const evHi = [
    'विज्ञान प्रदर्शनी',
    'खुला दिवस',
    'खेल दिवस',
    'वृक्षारोपण',
    'रोबोटिक्स कार्यशाला',
    'नाटक उत्सव',
    'पुस्तक मेला',
    'संगीत सभा',
    'वाद-विवाद',
    'चित्र प्रदर्शनी',
  ];
  for (let i = 0; i < 10; i++) {
    add('pages', en[i], hi[i], {
      slug: en[i].toLowerCase().replaceAll(' ', '-'),
      image: image(i),
      description:
        '## ' +
        en[i] +
        '\nAt ' +
        name +
        ', ' +
        [
          'our school began with a small community library.',
          'we teach children to question, create and collaborate.',
          'small groups build reading and number skills.',
          'students choose clubs and independent projects.',
          'visit the school office with age and address proof.',
          'need-based awards open every April.',
          'our library lends books every Friday.',
          'teams practice before morning assembly.',
          'representatives meet every month.',
          'terms begin in April and October.',
        ][i],
      descriptionHi:
        '## ' +
        hi[i] +
        '\n' +
        name +
        ' में ' +
        hi[i] +
        ' की विस्तृत जानकारी के लिए कार्यालय से संपर्क करें।',
    });
    add('faculty', names[i], names[i], {
      description: ['Mathematics', 'English', 'Hindi', 'Art', 'Science'][i % 5],
      descriptionHi: ['गणित', 'अंग्रेज़ी', 'हिन्दी', 'कला', 'विज्ञान'][i % 5],
    });
    add('events', events[i], evHi[i], {
      start: date(i * 4 - 4),
      end: date(i * 4 - 4),
      time: '10:00',
      endTime: '12:00',
      venue: 'Main campus',
      venueHi: 'मुख्य परिसर',
      image: image(5 + i),
      featured: i < 4 ? '1' : '0',
    });
    add('notices', events[i] + ' • Family circular', evHi[i] + ' • परिपत्र', {
      start: date(-i),
      description:
        'Please collect permission slips for ' +
        events[i] +
        ' from the class teacher.',
      descriptionHi: 'कृपया कक्षा अध्यापक से अनुमति पत्र लें।',
      pinned: i === 0 ? '1' : '0',
    });
  }
  const nav = [
    'Home',
    'About',
    'Academics',
    'Admissions',
    'Facilities',
    'Gallery',
    'Events',
    'Contact',
  ];
  nav.forEach((v, i) =>
    add(
      'menus',
      v,
      ['होम', 'परिचय', 'शिक्षा', 'प्रवेश', 'सुविधाएँ', 'गैलरी', 'कार्यक्रम', 'संपर्क'][i],
      {
        position: 'header',
        url:
          '#' +
          [
            'hero',
            'about',
            'academics',
            'admissions',
            'facilities',
            'gallery',
            'events',
            'contact',
          ][i],
      },
    ),
  );
  en.forEach((v, i) =>
    add('menus', v, hi[i], {
      position: 'header',
      parent: 'menus-' + (1 + Math.floor(i / 2)),
      page: 'pages-' + i,
    }),
  );
  for (let i = 0; i < 3; i++)
    add('menus', en[i], hi[i], {
      position: 'footer',
      column: String(i + 1),
      page: 'pages-' + i,
    });
  [
    'Library',
    'STEM lab',
    'Outdoor learning',
    'Sports arena',
    'Music room',
    'Smart classrooms',
    'Art studio',
    'School garden',
  ].forEach((v, i) =>
    add(
      'facilities',
      v,
      [
        'पुस्तकालय',
        'विज्ञान प्रयोगशाला',
        'खुले में शिक्षा',
        'खेल परिसर',
        'संगीत कक्ष',
        'स्मार्ट कक्षा',
        'कला कक्ष',
        'बगीचा',
      ][i],
      { image: image(16 + i) },
    ),
  );
  add('principal', 'A message from our principal', 'प्रधानाचार्य का संदेश', {
    description:
      'We make space for every child to ask questions, find friends and grow at ' +
      name +
      '.',
    descriptionHi: 'हम हर बच्चे को प्रश्न पूछने, दोस्त बनाने और आगे बढ़ने का अवसर देते हैं।',
  });
  add('academics', 'Learning by doing', 'अनुभव से शिक्षा', {
    description:
      'From field journals to working robots, every project starts with a question.',
    descriptionHi: 'हर परियोजना की शुरुआत एक प्रश्न से होती है।',
    image: image(3),
  });
  add('admissions', 'Join our community', 'हमसे जुड़ें', {
    description: 'Schedule a visit with our admissions team.',
    descriptionHi: 'प्रवेश टीम से मिलने का समय तय करें।',
    url: '#enquire',
  });
  ['Students', 'Educators', 'Clubs'].forEach((v, i) =>
    add('statistics', v, ['विद्यार्थी', 'शिक्षक', 'क्लब'][i], {
      value: ['820', '52', '24'][i],
    }),
  );
  const blocks = {
    hero: ['Home', 'होम'],
    about: ['Discover ' + name, 'परिचय'],
    statistics: ['Our community', 'हमारा समुदाय'],
    principal: ['Principal’s message', 'प्रधानाचार्य का संदेश'],
    notices: ['Notice board', 'सूचना पट्ट'],
    academics: ['Learning programmes', 'शिक्षण कार्यक्रम'],
    facilities: ['Life on campus', 'परिसर में जीवन'],
    events: ['Campus events', 'कार्यक्रम'],
    gallery: ['In pictures', 'चित्रावली'],
    achievements: ['Student achievements', 'उपलब्धियाँ'],
    testimonials: ['Family voices', 'अभिभावक अनुभव'],
    admissions: ['Admissions', 'प्रवेश'],
    faculty: ['Meet our teachers', 'हमारे शिक्षक'],
    contact: ['Get in touch', 'संपर्क करें'],
    downloads: ['Resources', 'संसाधन'],
  };
  const order = Object.keys(blocks);
  order.forEach((type) =>
    add('sections', blocks[type][0], blocks[type][1], {
      type,
      layout: 'cards',
      ...(type === 'about'
        ? {
            image: image(6),
            description: site.settings.about,
            descriptionHi: site.settings.aboutHi,
          }
        : {}),
    }),
  );
  return site;
}

export function pdf(text) {
  let out = '%PDF-1.4\n';
  const offsets = [];
  const stream =
    'BT /F1 16 Tf 44 720 Td (' +
    text +
    ') Tj 0 -40 Td /F1 11 Tf (School office - Visit Monday to Friday from 9 am to 3 pm for assistance.) Tj ET';
  for (const [i, obj] of [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ].entries()) {
    offsets.push(out.length);
    out += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
  }
  return Buffer.from(
    out +
      'xref\n0 6\n0000000000 65535 f \n' +
      offsets.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('') +
      'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' +
      out.length +
      '\n%%EOF',
  );
}
