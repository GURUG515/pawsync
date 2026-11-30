package com.pawsync.repository;

import com.pawsync.domain.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<UserEntity, String> {
    Optional<UserEntity> findByOktaSubject(String oktaSubject);
    Optional<UserEntity> findByEmailIgnoreCase(String email);
    List<UserEntity> findByStatusOrderByEmailAsc(com.pawsync.domain.enums.EntityStatus status);
}
