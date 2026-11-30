package com.pawsync.config;

import com.pawsync.domain.entity.*;
import com.pawsync.domain.enums.*;
import com.pawsync.repository.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;

@Component
public class DataSeeder implements CommandLineRunner {

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final ServiceRepository serviceRepository;
    private final StaffRepository staffRepository;
    private final ServiceStaffRepository serviceStaffRepository;
    private final StaffAvailabilityRepository availabilityRepository;
    private final BookingRepository bookingRepository;

    public DataSeeder(
            TenantRepository tenantRepository,
            UserRepository userRepository,
            ServiceRepository serviceRepository,
            StaffRepository staffRepository,
            ServiceStaffRepository serviceStaffRepository,
            StaffAvailabilityRepository availabilityRepository,
            BookingRepository bookingRepository
    ) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.serviceRepository = serviceRepository;
        this.staffRepository = staffRepository;
        this.serviceStaffRepository = serviceStaffRepository;
        this.availabilityRepository = availabilityRepository;
        this.bookingRepository = bookingRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (tenantRepository.count() > 0) {
            return;
        }
        seed(Instant.now());
    }

    public void seed(Instant referenceInstant) {
        ZoneId hpZone = ZoneId.of("America/Los_Angeles");
        ZoneId ppZone = ZoneId.of("America/New_York");

        tenantRepository.saveAll(List.of(
                new TenantEntity("tenant_happypaws", "Happy Paws", "happy-paws", hpZone.getId(), referenceInstant),
                new TenantEntity("tenant_pawsplay", "Paws & Play", "paws-and-play", ppZone.getId(), referenceInstant)
        ));

        userRepository.saveAll(List.of(
                new UserEntity("usr_hp_admin", "tenant_happypaws", "okta|hp-admin-01", "admin@happypaws.test", "Claire Bennett", Role.TENANT_ADMIN, EntityStatus.ACTIVE, referenceInstant),
                new UserEntity("usr_hp_staff", "tenant_happypaws", "okta|hp-staff-01", "staff@happypaws.test", "John Smith", Role.STAFF, EntityStatus.ACTIVE, referenceInstant),
                new UserEntity("usr_pp_admin", "tenant_pawsplay", "okta|pp-admin-01", "admin@pawsplay.test", "Marcus Vance", Role.TENANT_ADMIN, EntityStatus.ACTIVE, referenceInstant)
        ));

        serviceRepository.saveAll(List.of(
                svc("svc_hp_full_groom", "tenant_happypaws", "Full Grooming", "Complete grooming session with bath, haircut, nails, and ear care.", "Grooming", 90, "75.00", EntityStatus.ACTIVE, referenceInstant),
                svc("svc_hp_bath_dry", "tenant_happypaws", "Bath & Dry", "Gentle hypoallergenic wash and fluff blow-dry.", "Grooming", 45, "45.00", EntityStatus.ACTIVE, referenceInstant),
                svc("svc_hp_nail_trim", "tenant_happypaws", "Nail Trim", "Stress-free nail clipping and smoothing.", "Grooming", 30, "25.00", EntityStatus.ACTIVE, referenceInstant),
                svc("svc_hp_puppy_train", "tenant_happypaws", "Puppy Training", "Foundational obedience and leash manners.", "Training", 60, "65.00", EntityStatus.ACTIVE, referenceInstant),
                svc("svc_hp_teeth_clean", "tenant_happypaws", "Teeth Cleaning", "Ultrasonic enzymatic dental brushing.", "Wellness", 30, "35.00", EntityStatus.ACTIVE, referenceInstant),
                svc("svc_hp_shed_inactive", "tenant_happypaws", "Seasonal Shed Package", "Archived seasonal treatment.", "Grooming", 60, "60.00", EntityStatus.INACTIVE, referenceInstant),
                svc("svc_pp_dog_train", "tenant_pawsplay", "Dog Training", "Positive-reinforcement behavioral coaching.", "Training", 60, "85.00", EntityStatus.ACTIVE, referenceInstant),
                svc("svc_pp_nail_trim", "tenant_pawsplay", "Nail Trim", "Quick paw pad tidy and nail shaping.", "Grooming", 30, "30.00", EntityStatus.ACTIVE, referenceInstant)
        ));

        staffRepository.saveAll(List.of(
                stf("stf_hp_john", "tenant_happypaws", "usr_hp_staff", "John Smith", "john.smith@happypaws.test", "(555) 210-4812", "Senior Groomer", EntityStatus.ACTIVE, referenceInstant),
                stf("stf_hp_sarah", "tenant_happypaws", null, "Sarah Johnson", "sarah.johnson@happypaws.test", "(555) 210-4930", "Master Stylist", EntityStatus.ACTIVE, referenceInstant),
                stf("stf_hp_mike", "tenant_happypaws", null, "Mike Thomas", "mike.thomas@happypaws.test", "(555) 210-5104", "Behavior & Care Specialist", EntityStatus.ACTIVE, referenceInstant),
                stf("stf_hp_laura", "tenant_happypaws", null, "Laura Martinez", "laura.martinez@happypaws.test", "(555) 210-5399", "Groomer (On Leave)", EntityStatus.INACTIVE, referenceInstant),
                stf("stf_pp_alex", "tenant_pawsplay", null, "Alex Rivera", "alex.rivera@pawsplay.test", "(555) 891-2210", "Lead Dog Trainer", EntityStatus.ACTIVE, referenceInstant),
                stf("stf_pp_maya", "tenant_pawsplay", null, "Maya Lin", "maya.lin@pawsplay.test", "(555) 891-2245", "Grooming Specialist", EntityStatus.ACTIVE, referenceInstant)
        ));

        serviceStaffRepository.saveAll(List.of(
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_full_groom", "stf_hp_john", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_bath_dry", "stf_hp_john", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_nail_trim", "stf_hp_john", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_teeth_clean", "stf_hp_john", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_full_groom", "stf_hp_sarah", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_bath_dry", "stf_hp_sarah", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_nail_trim", "stf_hp_sarah", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_puppy_train", "stf_hp_mike", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_bath_dry", "stf_hp_mike", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_teeth_clean", "stf_hp_mike", referenceInstant),
                new ServiceStaffEntity("tenant_happypaws", "svc_hp_full_groom", "stf_hp_laura", referenceInstant),
                new ServiceStaffEntity("tenant_pawsplay", "svc_pp_dog_train", "stf_pp_alex", referenceInstant),
                new ServiceStaffEntity("tenant_pawsplay", "svc_pp_nail_trim", "stf_pp_maya", referenceInstant),
                new ServiceStaffEntity("tenant_pawsplay", "svc_pp_nail_trim", "stf_pp_alex", referenceInstant)
        ));

        int seq = 1;
        List<StaffAvailabilityEntity> avails = new java.util.ArrayList<>();
        for (int d : List.of(1, 2, 5, 6)) {
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_john", d, "09:00", "18:00", AvailabilityType.AVAILABLE));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_john", d, "13:00", "14:00", AvailabilityType.BREAK));
        }
        avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_john", 4, "10:00", "19:00", AvailabilityType.AVAILABLE));
        avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_john", 4, "13:30", "14:30", AvailabilityType.BREAK));

        for (int d : List.of(1, 2, 3, 4, 5)) {
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_sarah", d, "09:00", "18:00", AvailabilityType.AVAILABLE));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_sarah", d, "12:30", "13:30", AvailabilityType.BREAK));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_laura", d, "09:00", "17:00", AvailabilityType.AVAILABLE));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_pawsplay", "stf_pp_alex", d, "09:00", "18:00", AvailabilityType.AVAILABLE));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_pawsplay", "stf_pp_alex", d, "13:00", "14:00", AvailabilityType.BREAK));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_pawsplay", "stf_pp_maya", d, "09:00", "17:00", AvailabilityType.AVAILABLE));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_pawsplay", "stf_pp_maya", d, "12:00", "13:00", AvailabilityType.BREAK));
        }
        for (int d : List.of(2, 3, 4, 5, 6)) {
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_mike", d, "08:30", "17:00", AvailabilityType.AVAILABLE));
            avails.add(new StaffAvailabilityEntity("av_" + (seq++), "tenant_happypaws", "stf_hp_mike", d, "12:00", "13:00", AvailabilityType.BREAK));
        }
        availabilityRepository.saveAll(avails);

        LocalDate hpMonday = referenceInstant.atZone(hpZone).toLocalDate().with(DayOfWeek.MONDAY);
        LocalDate ppMonday = referenceInstant.atZone(ppZone).toLocalDate().with(DayOfWeek.MONDAY);

        bookingRepository.saveAll(List.of(
                booking("bk_hp_101", "tenant_happypaws", "svc_hp_full_groom", "stf_hp_john", hpMonday, "10:30", 90, hpZone, "Alex Johnson", "Bruno", "usr_hp_admin", referenceInstant),
                booking("bk_hp_102", "tenant_happypaws", "svc_hp_bath_dry", "stf_hp_sarah", hpMonday.plusDays(1), "09:30", 45, hpZone, "Elena Rostova", "Mochi", "usr_hp_admin", referenceInstant),
                booking("bk_hp_103", "tenant_happypaws", "svc_hp_puppy_train", "stf_hp_mike", hpMonday.plusDays(3), "11:00", 60, hpZone, "Daniel Lee", "Charlie", "usr_hp_admin", referenceInstant),
                booking("bk_pp_201", "tenant_pawsplay", "svc_pp_dog_train", "stf_pp_alex", ppMonday, "10:00", 60, ppZone, "Jordan Taylor", "Rocky", "usr_pp_admin", referenceInstant),
                booking("bk_pp_202", "tenant_pawsplay", "svc_pp_nail_trim", "stf_pp_maya", ppMonday.plusDays(2), "14:00", 30, ppZone, "Sophia Patel", "Coco", "usr_pp_admin", referenceInstant)
        ));
    }

    private ServiceEntity svc(String id, String tenantId, String name, String desc, String cat, int dur, String price, EntityStatus st, Instant now) {
        ServiceEntity e = new ServiceEntity();
        e.setId(id); e.setTenantId(tenantId); e.setName(name); e.setDescription(desc);
        e.setCategory(cat); e.setDurationMinutes(dur); e.setPrice(new BigDecimal(price));
        e.setStatus(st); e.setCreatedAt(now); e.setUpdatedAt(now);
        return e;
    }

    private StaffEntity stf(String id, String tenantId, String userId, String name, String email, String phone, String role, EntityStatus st, Instant now) {
        StaffEntity e = new StaffEntity();
        e.setId(id); e.setTenantId(tenantId); e.setUserId(userId); e.setName(name);
        e.setEmail(email); e.setPhone(phone); e.setRoleTitle(role); e.setStatus(st);
        e.setCreatedAt(now); e.setUpdatedAt(now);
        return e;
    }

    private BookingEntity booking(String id, String tenantId, String svcId, String stfId, LocalDate date, String time, int dur, ZoneId zone, String cust, String pet, String creator, Instant now) {
        Instant start = ZonedDateTime.of(date, LocalTime.parse(time), zone).toInstant();
        BookingEntity b = new BookingEntity();
        b.setId(id); b.setTenantId(tenantId); b.setServiceId(svcId); b.setStaffId(stfId);
        b.setStartAt(start); b.setEndAt(start.plusSeconds(dur * 60L)); b.setStatus(BookingStatus.CONFIRMED);
        b.setCustomerName(cust); b.setPetName(pet); b.setCreatedByUserId(creator);
        b.setCreatedAt(now); b.setUpdatedAt(now);
        return b;
    }
}
