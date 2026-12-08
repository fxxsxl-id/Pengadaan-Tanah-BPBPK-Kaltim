window.BHUMI_DATA = {
  center: [-6.19535, 106.8227],
  zoom: 18,
  places: [
    { name: 'Bundaran Hotel Indonesia, Jakarta Pusat', lat: -6.19506, lng: 106.82297, zoom: 18 },
    { name: 'Grand Indonesia Shopping Town', lat: -6.1953, lng: 106.8208, zoom: 18 },
    { name: 'Monumen Nasional (Monas)', lat: -6.1754, lng: 106.8272, zoom: 16 },
    { name: 'Kementerian ATR/BPN, Kebayoran Baru', lat: -6.2365, lng: 106.7985, zoom: 17 },
    { name: 'Kota Bandung', lat: -6.9175, lng: 107.6191, zoom: 14 },
    { name: 'Kota Surabaya', lat: -7.2575, lng: 112.7521, zoom: 14 }
  ],
  // Bidang contoh (simulasi) di sisi barat daya Bundaran HI
  parcel: {
    type: 'Feature',
    properties: {
      NIB: '09.01.03.01.00001 (contoh)',
      'Tipe Hak': 'Hak Guna Bangunan',
      'Luas (m²)': '≈ 28.400',
      Kelurahan: 'Menteng',
      Kecamatan: 'Menteng',
      'Kota': 'Jakarta Pusat',
      Catatan: 'Data simulasi, bukan data resmi'
    },
    geometry: { type: 'Polygon', coordinates: [[
      [106.82105, -6.19445], [106.82150, -6.19425], [106.82185, -6.19455], [106.82225, -6.19560],
      [106.82235, -6.19700], [106.82205, -6.19735], [106.82120, -6.19660], [106.82070, -6.19560],
      [106.82085, -6.19490], [106.82105, -6.19445]
    ]] }
  },
  catalog: [
    { id: 'tanah', name: 'Peta Bidang Tanah & Pola Ruang', desc: 'Overlay warna: bidang (oranye), jalan/ruang publik (hijau), tepi jalan (biru).', on: true,
      legend: [['#fbbe5a', 'Bidang tanah'], ['#7dcf85', 'Jalan / ruang publik'], ['#2f69a0', 'Tepi jalan / saluran'], ['#c9a227', 'Bidang terpilih']] },
    { id: 'label', name: 'Label Jalan & POI', desc: 'Nama jalan dan tempat.', on: true, legend: [] }
  ]
};
