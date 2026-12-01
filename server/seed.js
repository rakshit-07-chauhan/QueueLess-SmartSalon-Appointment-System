/**
 * QueueLess - Complete Database Seeder Script
 * Seeds 5 Diverse Real-World Salons with full catalogues, specialist teams,
 * and active queue tokens across Muradnagar (KIET University), Ghaziabad, and Noida.
 *
 * Usage:
 *   npm run seed
 *   node server/seed.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const {
  User,
  Salon,
  Service,
  Staff,
  Appointment,
  QueueEntry
} = require('./models');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/queueless_db';

async function seedDatabase() {
  console.log('\n=============================================================');
  console.log('🌱 STARTING QUEUELESS COMPREHENSIVE DATABASE SEEDING');
  console.log('=============================================================\n');

  try {
    const isAlreadyConnected = mongoose.connection.readyState === 1;
    if (!isAlreadyConnected) {
      console.log(`Connecting to MongoDB Atlas...`);
      await mongoose.connect(MONGODB_URI);
      console.log(`✅ Connected successfully to database.\n`);
    }

    // 1. Clean existing records
    console.log('🧹 Clearing previous collections...');
    await Promise.all([
      User.deleteMany({}),
      Salon.deleteMany({}),
      Service.deleteMany({}),
      Staff.deleteMany({}),
      Appointment.deleteMany({}),
      QueueEntry.deleteMany({})
    ]);
    console.log('✅ Collections reset.\n');

    // 2. Seed System Admin & 5 Salon Owners / Managers
    console.log('👤 Seeding System Admin & 5 Salon Partners/Managers...');
    
    const adminUser = await User.create({
      name: 'System Administrator',
      email: 'admin@queueless.com',
      phone: '9999999999',
      password: 'Password123!',
      role: 'admin',
      accountStatus: 'active'
    });

    const owner1 = await User.create({
      name: 'Rajesh Sharma',
      email: 'owner1@queueless.com',
      phone: '9876543211',
      password: 'Password123!',
      role: 'shopkeeper',
      accountStatus: 'active'
    });

    const owner2 = await User.create({
      name: 'Vikram Malhotra',
      email: 'owner2@queueless.com',
      phone: '9876543212',
      password: 'Password123!',
      role: 'shopkeeper',
      accountStatus: 'active'
    });

    const owner3 = await User.create({
      name: 'Meera Kapoor',
      email: 'owner3@queueless.com',
      phone: '9876543213',
      password: 'Password123!',
      role: 'shopkeeper',
      accountStatus: 'active'
    });

    const owner4 = await User.create({
      name: 'Suresh Verma',
      email: 'owner4@queueless.com',
      phone: '9876543214',
      password: 'Password123!',
      role: 'shopkeeper',
      accountStatus: 'active'
    });

    const owner5 = await User.create({
      name: 'Tanvi Singhal',
      email: 'owner5@queueless.com',
      phone: '9876543215',
      password: 'Password123!',
      role: 'shopkeeper',
      accountStatus: 'active'
    });

    // Sample Customer Users
    const cust1 = await User.create({
      name: 'Anjali Gupta',
      email: 'anjali@example.com',
      phone: '9810011223',
      password: 'Password123!',
      role: 'customer',
      accountStatus: 'active'
    });

    const cust2 = await User.create({
      name: 'Rohan Verma',
      email: 'rohan@example.com',
      phone: '9810022334',
      password: 'Password123!',
      role: 'customer',
      accountStatus: 'active'
    });

    console.log(`✅ Seeded Admin, 5 Salon Owners, and Sample Customers.\n`);

    // 3. Seed 5 Distinct Salons (Accurate GeoJSON coordinates for 1 KM / 2 KM radius matching)
    console.log('💈 Seeding 5 Salons near Muradnagar KIET, Raj Nagar Ghaziabad & Sector 18 Noida...');

    // Salon 1: The Royal Crown (Muradnagar KIET Area - 0.4 KM from KIET)
    const salon1 = await Salon.create({
      ownerId: owner1._id,
      salonName: 'The Royal Crown Luxury Salon & Spa',
      description: 'Luxury hair styling, beard grooming, organic gold facials, and rejuvenating head massages right near KIET University campus.',
      address: 'Shop 4, Campus Arcade Road, Near KIET University Main Gate',
      city: 'Muradnagar',
      state: 'Uttar Pradesh',
      pincode: '201206',
      location: {
        type: 'Point',
        coordinates: [77.4988, 28.7532] // ~0.4 km from KIET (28.7525, 77.5020)
      },
      phone: '9876543211',
      images: [
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80'
      ],
      openingHours: '09:00',
      closingHours: '21:00',
      weeklyHolidays: ['Tuesday'],
      status: 'active',
      approvalStatus: 'approved'
    });

    // Salon 2: Urban Fade Studio & Grooming Bar (Muradnagar Main Market - 1.1 KM from KIET)
    const salon2 = await Salon.create({
      ownerId: owner2._id,
      salonName: 'Urban Fade Studio & Grooming Bar',
      description: 'Trendsetting barbershop and grooming studio specializing in skin fades, beard sculpting, charcoal facials, and hair botox.',
      address: 'Shop 14, Main Market, Muradnagar',
      city: 'Muradnagar',
      state: 'Uttar Pradesh',
      pincode: '201206',
      location: {
        type: 'Point',
        coordinates: [77.5045, 28.7580] // ~1.1 km from KIET
      },
      phone: '9876543212',
      images: [
        'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=800&q=80'
      ],
      openingHours: '10:00',
      closingHours: '22:00',
      weeklyHolidays: ['Wednesday'],
      status: 'active',
      approvalStatus: 'approved'
    });

    // Salon 3: Bliss & Beauty Unisex Salon (RDC Raj Nagar, Ghaziabad)
    const salon3 = await Salon.create({
      ownerId: owner3._id,
      salonName: 'Bliss & Beauty Unisex Salon',
      description: 'Comprehensive unisex salon offering bridal glam makeup, hydra-facials, ammonia-free coloring, and deluxe pedicures.',
      address: 'RDC Concrete Plaza, Raj Nagar, Ghaziabad',
      city: 'Ghaziabad',
      state: 'Uttar Pradesh',
      pincode: '201002',
      location: {
        type: 'Point',
        coordinates: [77.4430, 28.6860]
      },
      phone: '9876543213',
      images: [
        'https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80'
      ],
      openingHours: '09:30',
      closingHours: '20:30',
      weeklyHolidays: ['Monday'],
      status: 'active',
      approvalStatus: 'approved'
    });

    // Salon 4: Classic Scissorcuts Family Parlour (Raj Nagar Extension)
    const salon4 = await Salon.create({
      ownerId: owner4._id,
      salonName: 'Classic Scissorcuts Family Parlour',
      description: 'Affordable, family-friendly grooming parlour offering classic haircuts, herbal facials, threading, and traditional hot-towel shaves.',
      address: 'Tower 4 Commercial Arcade, Raj Nagar Ext, Ghaziabad',
      city: 'Ghaziabad',
      state: 'Uttar Pradesh',
      pincode: '201017',
      location: {
        type: 'Point',
        coordinates: [77.4380, 28.7020]
      },
      phone: '9876543214',
      images: [
        'https://images.unsplash.com/photo-1534778310322-6469493f1d32?auto=format&fit=crop&w=800&q=80'
      ],
      openingHours: '08:30',
      closingHours: '21:00',
      weeklyHolidays: ['Thursday'],
      status: 'active',
      approvalStatus: 'approved'
    });

    // Salon 5: Aura Wellness & Day Spa (Sector 18 Noida)
    const salon5 = await Salon.create({
      ownerId: owner5._id,
      salonName: 'Aura Wellness & Day Spa',
      description: 'Tranquil sanctuary offering aromatherapy, deep tissue massages, holistic scalp therapies, and organic marine skincare.',
      address: 'Wave Mall Galleria, Sector 18, Noida',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: '201301',
      location: {
        type: 'Point',
        coordinates: [77.3265, 28.5710]
      },
      phone: '9876543215',
      images: [
        'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=800&q=80'
      ],
      openingHours: '10:00',
      closingHours: '21:00',
      weeklyHolidays: ['Monday'],
      status: 'active',
      approvalStatus: 'approved'
    });

    console.log(`✅ Seeded 5 Salons successfully.\n`);

    // 4. Seed Services for each Salon
    console.log('✂️ Seeding Multiple Services for each Salon...');

    // Services for Salon 1 (Royal Crown)
    const s1_services = await Service.create([
      {
        salonId: salon1._id,
        serviceName: 'Precision Haircut & Styling',
        category: 'Hair',
        description: 'Personalized stylist consultation, hair wash, precision scissors cut, and matte finish styling.',
        price: 250,
        durationMinutes: 30,
        isActive: true
      },
      {
        salonId: salon1._id,
        serviceName: 'Royal Hot-Towel Beard Sculpting',
        category: 'Beard',
        description: 'Hot towel compress, straight razor contouring, and nourishing cedarwood beard balm.',
        price: 150,
        durationMinutes: 20,
        isActive: true
      },
      {
        salonId: salon1._id,
        serviceName: '24K Gold Glow Radiance Facial',
        category: 'Skin',
        description: 'Deep cleansing, gold foil mask, antioxidant serum infusion, and acupressure glow massage.',
        price: 899,
        durationMinutes: 45,
        isActive: true
      },
      {
        salonId: salon1._id,
        serviceName: 'Moroccan Argan Oil Hair Spa',
        category: 'Hair',
        description: 'Scalp detoxification, deep hydration hair mask, ozone steam, and 15-min head massage.',
        price: 699,
        durationMinutes: 45,
        isActive: true
      },
      {
        salonId: salon1._id,
        serviceName: 'Deep Tissue Head & Shoulder Massage',
        category: 'Spa',
        description: 'Targeted pressure point therapy to release neck tension, stress, and eye strain.',
        price: 499,
        durationMinutes: 30,
        isActive: true
      },
      {
        salonId: salon1._id,
        serviceName: 'Anti-Dandruff Intensive Scalp Treatment',
        category: 'Hair',
        description: 'Tea tree active exfoliation, high frequency treatment, and soothing anti-microbial tonic.',
        price: 550,
        durationMinutes: 35,
        isActive: true
      }
    ]);

    // Services for Salon 2 (Urban Fade)
    const s2_services = await Service.create([
      {
        salonId: salon2._id,
        serviceName: 'Signature Skin Fade & Textured Crop',
        category: 'Hair',
        description: 'Seamless zero skin fade, clipper blending, textured top, and razor edge finish.',
        price: 200,
        durationMinutes: 30,
        isActive: true
      },
      {
        salonId: salon2._id,
        serviceName: 'Activated Charcoal Detox Facial',
        category: 'Skin',
        description: 'Deep blackhead extraction, charcoal peel masque, and cooling cucumber mist.',
        price: 450,
        durationMinutes: 30,
        isActive: true
      },
      {
        salonId: salon2._id,
        serviceName: 'Razor Sharp Beard Lineup',
        category: 'Beard',
        description: 'Sharp cheek and neckline contouring with warm foam and soothing aloe vera gel.',
        price: 120,
        durationMinutes: 20,
        isActive: true
      },
      {
        salonId: salon2._id,
        serviceName: 'Hair Botox & Gloss Treatment',
        category: 'Hair',
        description: 'Protein deep conditioning therapy for repairing damaged, bleached, or frizzy hair.',
        price: 1499,
        durationMinutes: 60,
        isActive: true
      },
      {
        salonId: salon2._id,
        serviceName: 'Executive Express Manicure',
        category: 'Nails',
        description: 'Cuticle trimming, nail buffing, hand scrub, and hydrating lotion massage.',
        price: 350,
        durationMinutes: 25,
        isActive: true
      }
    ]);

    // Services for Salon 3 (Bliss & Beauty)
    const s3_services = await Service.create([
      {
        salonId: salon3._id,
        serviceName: 'HD Bridal & Glamour Party Makeup',
        category: 'Makeup',
        description: 'High-definition radiant makeup with contouring, lashes, and 12-hour setting spray.',
        price: 2999,
        durationMinutes: 90,
        isActive: true
      },
      {
        salonId: salon3._id,
        serviceName: 'Hydra-Facial Deep Infusion',
        category: 'Skin',
        description: 'Vortex suction, hyaluronic acid hydration infusion, and LED phototherapy.',
        price: 1299,
        durationMinutes: 50,
        isActive: true
      },
      {
        salonId: salon3._id,
        serviceName: 'Global Hair Color (Ammonia Free)',
        category: 'Hair',
        description: 'Full rich single tone hair coloring with shine serum and color-lock treatment.',
        price: 1899,
        durationMinutes: 75,
        isActive: true
      },
      {
        salonId: salon3._id,
        serviceName: 'Keratin Protein Smoothening',
        category: 'Hair',
        description: 'Formaldehyde-free keratin bonding therapy for silky, frizz-resistant hair.',
        price: 2499,
        durationMinutes: 90,
        isActive: true
      },
      {
        salonId: salon3._id,
        serviceName: 'Deluxe Pedicure & Sea Salt Scrub',
        category: 'Nails',
        description: 'Foot bath soak, callus buffing, exfoliating sea salt scrub, and gel finish.',
        price: 499,
        durationMinutes: 35,
        isActive: true
      }
    ]);

    // Services for Salon 4 (Classic Scissorcuts)
    const s4_services = await Service.create([
      {
        salonId: salon4._id,
        serviceName: "Classic Men's Haircut",
        category: 'Hair',
        description: 'Standard scissors and clipper haircut with hair tonic and clean neck trim.',
        price: 120,
        durationMinutes: 20,
        isActive: true
      },
      {
        salonId: salon4._id,
        serviceName: "Women's Feather / Layer Cut",
        category: 'Hair',
        description: 'Gentle hair wash, volume layering, and bouncy round-brush blowdry styling.',
        price: 350,
        durationMinutes: 35,
        isActive: true
      },
      {
        salonId: salon4._id,
        serviceName: 'Herbal Fruit Radiance Facial',
        category: 'Skin',
        description: 'Natural papaya and orange extracts for gentle dead skin exfoliation and instant radiance.',
        price: 399,
        durationMinutes: 30,
        isActive: true
      },
      {
        salonId: salon4._id,
        serviceName: 'Traditional Hot Lather Shave',
        category: 'Beard',
        description: 'Warm lathering, classic straight razor shave, and cooling alum splash.',
        price: 80,
        durationMinutes: 15,
        isActive: true
      }
    ]);

    // Services for Salon 5 (Aura Wellness & Spa)
    const s5_services = await Service.create([
      {
        salonId: salon5._id,
        serviceName: 'Aromatherapy Full Body Relaxation Massage',
        category: 'Spa',
        description: 'Lavender and bergamot essential oils with Swedish gliding strokes to eliminate fatigue.',
        price: 1599,
        durationMinutes: 60,
        isActive: true
      },
      {
        salonId: salon5._id,
        serviceName: 'Ayurvedic Scalp & Head Oil Therapy',
        category: 'Spa',
        description: 'Warm sesame and bhringraj herbal oil treatment with deep hair root nourishment.',
        price: 599,
        durationMinutes: 35,
        isActive: true
      },
      {
        salonId: salon5._id,
        serviceName: 'Organic Marine Algae Detox Facial',
        category: 'Skin',
        description: 'Spirulina algae peel, marine collagen serum, and lymphatic drainage face massage.',
        price: 999,
        durationMinutes: 45,
        isActive: true
      },
      {
        salonId: salon5._id,
        serviceName: 'Anti-Frizz Gloss Treatment',
        category: 'Hair',
        description: 'Silicone-free plant keratin mask for restoring high-shine gloss and softness.',
        price: 1199,
        durationMinutes: 45,
        isActive: true
      }
    ]);

    console.log(`✅ Seeded a total of 25 comprehensive services across all 5 salons.\n`);

    // 5. Seed Professional Stylists for Each Salon
    console.log('👥 Seeding Specialist Stylists for each salon with assigned qualifications...');

    // Stylists for Salon 1 (Royal Crown)
    const s1_staff = await Staff.create([
      {
        salonId: salon1._id,
        name: 'Priya Sharma',
        phone: '9876500101',
        roleTitle: 'Master Hair Stylist & Educator',
        assignedServices: [s1_services[0]._id, s1_services[3]._id, s1_services[5]._id], // Haircuts, Spas
        workingSchedule: { startTime: '09:30', endTime: '19:30' },
        breaks: [{ startTime: '13:30', endTime: '14:30' }],
        weeklyHolidays: ['Monday'],
        isActive: true
      },
      {
        salonId: salon1._id,
        name: 'Rahul Verma',
        phone: '9876500102',
        roleTitle: 'Senior Barber & Beard Architect',
        assignedServices: [s1_services[0]._id, s1_services[1]._id], // Hair & Beard
        workingSchedule: { startTime: '10:00', endTime: '20:30' },
        breaks: [{ startTime: '14:00', endTime: '15:00' }],
        weeklyHolidays: ['Wednesday'],
        isActive: true
      },
      {
        salonId: salon1._id,
        name: 'Ananya Singh',
        phone: '9876500103',
        roleTitle: 'Skin & Glow Aesthetician',
        assignedServices: [s1_services[2]._id, s1_services[4]._id], // Facials & Massage
        workingSchedule: { startTime: '10:00', endTime: '19:00' },
        breaks: [{ startTime: '13:00', endTime: '14:00' }],
        weeklyHolidays: ['Thursday'],
        isActive: true
      },
      {
        salonId: salon1._id,
        name: 'Vikram Patel',
        phone: '9876500104',
        roleTitle: 'Spa & Scalp Therapist',
        assignedServices: [s1_services[3]._id, s1_services[4]._id, s1_services[5]._id], // Spas & Massages
        workingSchedule: { startTime: '09:00', endTime: '18:30' },
        breaks: [{ startTime: '13:00', endTime: '14:00' }],
        weeklyHolidays: ['Friday'],
        isActive: true
      }
    ]);

    // Stylists for Salon 2 (Urban Fade)
    const s2_staff = await Staff.create([
      {
        salonId: salon2._id,
        name: 'Karan Malhotra',
        phone: '9876500201',
        roleTitle: 'Creative Director & Fade Specialist',
        assignedServices: [s2_services[0]._id, s2_services[2]._id],
        workingSchedule: { startTime: '10:00', endTime: '21:00' },
        breaks: [{ startTime: '14:00', endTime: '15:00' }],
        weeklyHolidays: ['Monday'],
        isActive: true
      },
      {
        salonId: salon2._id,
        name: 'Sameer Khan',
        phone: '9876500202',
        roleTitle: 'Color & Texture Artist',
        assignedServices: [s2_services[0]._id, s2_services[3]._id],
        workingSchedule: { startTime: '10:30', endTime: '21:30' },
        breaks: [{ startTime: '15:00', endTime: '16:00' }],
        weeklyHolidays: ['Thursday'],
        isActive: true
      },
      {
        salonId: salon2._id,
        name: 'Deepa Rawat',
        phone: '9876500203',
        roleTitle: 'Nail & Facial Tech',
        assignedServices: [s2_services[1]._id, s2_services[4]._id],
        workingSchedule: { startTime: '11:00', endTime: '20:00' },
        breaks: [{ startTime: '14:00', endTime: '14:45' }],
        weeklyHolidays: ['Tuesday'],
        isActive: true
      }
    ]);

    // Stylists for Salon 3 (Bliss & Beauty)
    const s3_staff = await Staff.create([
      {
        salonId: salon3._id,
        name: 'Meera Kapoor',
        phone: '9876500301',
        roleTitle: 'Celebrity Makeup & Bridal Artist',
        assignedServices: [s3_services[0]._id, s3_services[1]._id],
        workingSchedule: { startTime: '10:00', endTime: '19:00' },
        breaks: [{ startTime: '13:00', endTime: '14:00' }],
        weeklyHolidays: ['Tuesday'],
        isActive: true
      },
      {
        salonId: salon3._id,
        name: 'Amit Joshi',
        phone: '9876500302',
        roleTitle: 'Senior Colorist & Hair Specialist',
        assignedServices: [s3_services[2]._id, s3_services[3]._id],
        workingSchedule: { startTime: '09:30', endTime: '19:30' },
        breaks: [{ startTime: '14:00', endTime: '15:00' }],
        weeklyHolidays: ['Wednesday'],
        isActive: true
      },
      {
        salonId: salon3._id,
        name: 'Sneha Roy',
        phone: '9876500303',
        roleTitle: 'Hydra-Facial & Aesthetician',
        assignedServices: [s3_services[1]._id, s3_services[4]._id],
        workingSchedule: { startTime: '10:00', endTime: '20:00' },
        breaks: [{ startTime: '13:30', endTime: '14:30' }],
        weeklyHolidays: ['Thursday'],
        isActive: true
      }
    ]);

    // Stylists for Salon 4 (Classic Scissorcuts)
    const s4_staff = await Staff.create([
      {
        salonId: salon4._id,
        name: 'Rajesh Kumar',
        phone: '9876500401',
        roleTitle: 'Senior Barber',
        assignedServices: [s4_services[0]._id, s4_services[3]._id],
        workingSchedule: { startTime: '08:30', endTime: '18:30' },
        breaks: [{ startTime: '13:00', endTime: '14:00' }],
        weeklyHolidays: ['Tuesday'],
        isActive: true
      },
      {
        salonId: salon4._id,
        name: 'Sunita Devi',
        phone: '9876500402',
        roleTitle: "Women's Styling & Skin Expert",
        assignedServices: [s4_services[1]._id, s4_services[2]._id],
        workingSchedule: { startTime: '09:30', endTime: '19:30' },
        breaks: [{ startTime: '14:00', endTime: '15:00' }],
        weeklyHolidays: ['Wednesday'],
        isActive: true
      }
    ]);

    // Stylists for Salon 5 (Aura Wellness & Spa)
    const s5_staff = await Staff.create([
      {
        salonId: salon5._id,
        name: 'Maya Krishnan',
        phone: '9876500501',
        roleTitle: 'Holistic Spa Practitioner',
        assignedServices: [s5_services[0]._id, s5_services[1]._id],
        workingSchedule: { startTime: '10:00', endTime: '19:30' },
        breaks: [{ startTime: '13:30', endTime: '14:30' }],
        weeklyHolidays: ['Tuesday'],
        isActive: true
      },
      {
        salonId: salon5._id,
        name: 'Arjun Nair',
        phone: '9876500502',
        roleTitle: 'Senior Hair Spa Specialist',
        assignedServices: [s5_services[1]._id, s5_services[3]._id],
        workingSchedule: { startTime: '10:30', endTime: '20:30' },
        breaks: [{ startTime: '14:00', endTime: '15:00' }],
        weeklyHolidays: ['Wednesday'],
        isActive: true
      }
    ]);

    console.log(`✅ Seeded a total of 14 qualified stylists.\n`);

    // 6. Seed Sample Live Queue Entries & Appointments for Today
    console.log('⚡ Seeding Live Appointments & Real-Time Queue Entries for Viva Demo...');
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Sample Appointment 1 (In-service at Royal Crown)
    const apptStart1 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0));
    const apptEnd1 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 10, 30, 0));

    const appt1 = await Appointment.create({
      customerId: cust1._id,
      customerName: 'Anjali Gupta',
      customerPhone: '9810011223',
      salonId: salon1._id,
      serviceId: s1_services[0]._id,
      staffId: s1_staff[0]._id,
      appointmentDate: todayStr,
      startAt: apptStart1,
      endAt: apptEnd1,
      status: 'in-service',
      tokenNumber: 'Q-101',
      bookingReference: 'QL-BK-DEMO-101',
      notes: 'Please keep light bangs in front.'
    });

    await QueueEntry.create({
      salonId: salon1._id,
      appointmentId: appt1._id,
      queueDate: todayStr,
      tokenNumber: 'Q-101',
      customerName: 'Anjali Gupta',
      customerPhone: '9810011223',
      serviceName: s1_services[0].serviceName,
      staffName: s1_staff[0].name,
      staffId: s1_staff[0]._id,
      queueStatus: 'in-progress',
      estimatedDurationMinutes: s1_services[0].durationMinutes,
      startedAt: apptStart1,
      isWalkIn: false
    });

    // Sample Appointment 2 (Waiting in queue at Royal Crown)
    const apptStart2 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 11, 0, 0));
    const apptEnd2 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 11, 45, 0));

    const appt2 = await Appointment.create({
      customerId: cust2._id,
      customerName: 'Rohan Verma',
      customerPhone: '9810022334',
      salonId: salon1._id,
      serviceId: s1_services[2]._id,
      staffId: s1_staff[2]._id,
      appointmentDate: todayStr,
      startAt: apptStart2,
      endAt: apptEnd2,
      status: 'in-queue',
      tokenNumber: 'Q-102',
      bookingReference: 'QL-BK-DEMO-102',
      notes: 'Skin sensitivity to chemical perfumes.'
    });

    await QueueEntry.create({
      salonId: salon1._id,
      appointmentId: appt2._id,
      queueDate: todayStr,
      tokenNumber: 'Q-102',
      customerName: 'Rohan Verma',
      customerPhone: '9810022334',
      serviceName: s1_services[2].serviceName,
      staffName: s1_staff[2].name,
      staffId: s1_staff[2]._id,
      queueStatus: 'waiting',
      position: 1,
      estimatedWaitMinutes: 15,
      isWalkIn: false
    });

    // Sample Appointment 3 (Completed earlier today)
    const apptStart3 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0));
    const apptEnd3 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 9, 20, 0));

    const appt3 = await Appointment.create({
      customerName: 'Kunal Singhal (Walk-in)',
      customerPhone: '9870001234',
      salonId: salon1._id,
      serviceId: s1_services[1]._id,
      staffId: s1_staff[1]._id,
      appointmentDate: todayStr,
      startAt: apptStart3,
      endAt: apptEnd3,
      status: 'completed',
      tokenNumber: 'Q-100',
      bookingReference: 'QL-BK-DEMO-100'
    });

    await QueueEntry.create({
      salonId: salon1._id,
      appointmentId: appt3._id,
      queueDate: todayStr,
      tokenNumber: 'Q-100',
      customerName: 'Kunal Singhal (Walk-in)',
      customerPhone: '9870001234',
      serviceName: s1_services[1].serviceName,
      staffName: s1_staff[1].name,
      staffId: s1_staff[1]._id,
      queueStatus: 'completed',
      estimatedDurationMinutes: s1_services[1].durationMinutes,
      startedAt: apptStart3,
      completedAt: apptEnd3,
      isWalkIn: true
    });

    console.log(`✅ Seeded live appointments and queue entries for instant viva demo.\n`);

    console.log('=============================================================');
    console.log('🎉 QUEUELESS DATABASE SEEDING COMPLETED SUCCESSFULLY!');
    console.log('=============================================================');
    console.log('\n🔑 LOGIN CREDENTIALS FOR VIVA DEMONSTRATION:');
    console.log('-------------------------------------------------------------');
    console.log('👑 Admin Portal:');
    console.log('   Email:    admin@queueless.com');
    console.log('   Password: Password123!');
    console.log('\n💈 Salon 1 (The Royal Crown - Muradnagar KIET):');
    console.log('   Email:    owner1@queueless.com');
    console.log('   Password: Password123!');
    console.log('\n💈 Salon 2 (Urban Fade Studio - Muradnagar):');
    console.log('   Email:    owner2@queueless.com');
    console.log('   Password: Password123!');
    console.log('\n💈 Salon 3 (Bliss & Beauty - Raj Nagar Ghaziabad):');
    console.log('   Email:    owner3@queueless.com');
    console.log('   Password: Password123!');
    console.log('\n💈 Salon 4 (Classic Scissorcuts - Raj Nagar Ext):');
    console.log('   Email:    owner4@queueless.com');
    console.log('   Password: Password123!');
    console.log('\n💈 Salon 5 (Aura Wellness & Spa - Noida Sec 18):');
    console.log('   Email:    owner5@queueless.com');
    console.log('   Password: Password123!');
    console.log('-------------------------------------------------------------');
    console.log('👥 Customers: NO LOGIN REQUIRED! Simply choose a salon & book.\n');

  } catch (error) {
    console.error('❌ Error seeding database:', error);
    throw error;
  }
}

// Execute standalone if called directly
if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = { seedDatabase };
