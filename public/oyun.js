// ============================================================================
// MODÜL 4: KONTROLLER, JOYSTICK VE ANA OYUN DÖNGÜSÜ (ANIMATE)
// ============================================================================

const socket = io();

document.getElementById('btn-launch-game').addEventListener('click', startNewRoundFlow);
document.getElementById('btn-rematch').addEventListener('click', startNewRoundFlow);
document.getElementById('btn-back-lobby').addEventListener('click', () => {
    if (roundInterval) clearInterval(roundInterval);
    gameState = 'LOBBY';
    document.getElementById('gameover-overlay').style.display = 'none';
    document.getElementById('lobby-overlay').style.display = 'flex';
});

document.getElementById('sabotage-btn').addEventListener('click', triggerSabotage);
document.getElementById('btn-super').addEventListener('click', handleMySuperPower);
document.getElementById('btn-tut').addEventListener('click', handleTutFirlat);
document.getElementById('btn-birak').addEventListener('click', handleYereDizBirak);
document.getElementById('btn-vur').addEventListener('click', handleVur);
document.getElementById('btn-kos').addEventListener('pointerdown', () => isRunning = true);
document.getElementById('btn-kos').addEventListener('pointerup', () => isRunning = false);

function lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    return current + diff * t;
}

const keys = {};
window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k === 'e' || e.code === 'Space') handleTutFirlat();
    if (k === 'g') handleYereDizBirak();
    if (k === 'f') handleVur();
    if (k === 'r') handleMySuperPower();
    if (k === 'q') triggerSabotage();
    if (e.key === 'Shift') isRunning = true;
});
window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
    if (e.key === 'Shift') isRunning = false;
});

const joyZone = document.getElementById('joystick-zone');
const joyKnob = document.getElementById('joystick-knob');
let joyVec = { x: 0, z: 0 }, joyActive = false;

joyZone.addEventListener('pointerdown', (e) => { joyActive = true; updateJoystick(e); });
window.addEventListener('pointermove', (e) => { if (joyActive) updateJoystick(e); });
window.addEventListener('pointerup', () => {
    joyActive = false; joyVec = { x: 0, z: 0 };
    joyKnob.style.transform = `translate(0px, 0px)`;
});

function updateJoystick(e) {
    const rect = joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const maxR = 38, dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyVec = { x: dx / maxR, z: dy / maxR };
}

const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const now = clock.getElapsedTime();

    const meGroup = myActor.rootGroup;

    if (gameState !== 'PLAYING') {
        animateActorVertices(myActor, now);
        npcBots.forEach(b => animateActorVertices(b.actor, now));
        camera.position.x += (Math.sin(now * 0.25) * 6 - camera.position.x) * 0.05;
        camera.position.y += (16 - camera.position.y) * 0.05;
        camera.position.z += (17 + Math.cos(now * 0.25) * 4 - camera.position.z) * 0.05;
        camera.lookAt(0, 1, 2);
        renderer.render(scene, camera);
        return;
    }

    const currentRoom = getRoomInfoAt(meGroup.position.x, meGroup.position.z);

    if (myHitCooldown > 0) myHitCooldown--;
    if (myUltCooldown > 0) {
        myUltCooldown--;
        if (myUltCooldown % 15 === 0) updateSuperButtonUI();
    }
    if (myShieldTimer > 0) {
        myShieldTimer--;
        myActor.shieldMesh.rotation.y += 0.08;
        if (myShieldTimer === 0) myActor.shieldMesh.visible = false;
    }
    if (myDashTimer > 0) myDashTimer--;
    if (sabotageCooldown > 0) sabotageCooldown--;

    if (floodTimer > 0) {
        floodTimer--;
        if (floodTimer === 0) {
            if (typeof clearAllWaterPuddles === 'function') clearAllWaterPuddles();
            sabotageNodes.forEach(n => {
                if (n.id === 'valve') { n.isBroken = false; n.banner.updateBanner(true, 0, false); }
            });
            document.getElementById('heldItemText').innerText = `🚰 Su baskını sona erdi, kuru odalar normale döndü!`;
        }
    }

    if (reverseCtrlTimer > 0) reverseCtrlTimer--;

    if (blackoutTimer > 0) {
        blackoutTimer--;
        if (blackoutTimer === 0) {
            hemiLight.intensity = 0.45;
            dirLight.intensity = 0.58;
            mySpotLight.intensity = 0.55;
            flashlight.intensity = 0.0;
            sabotageNodes.forEach(n => { if (n.id === 'breaker') n.isBroken = false; });
            document.getElementById('heldItemText').innerText = `💡 Elektrikler Geldi!`;
        }
    }

    // El Fenerini karakterin baktığı yöne çevir
    flashlight.position.set(meGroup.position.x, 1.35, meGroup.position.z);
    flashTarget.position.set(meGroup.position.x + lastMoveDir.x * 6, 0.5, meGroup.position.z + lastMoveDir.z * 6);

    // Sabotaj Noktaları Pusula Okları Takibi
    sabotageNodes.forEach(node => {
        const showArrow = (activeMission && activeMission.isSaboteur) || node.isBroken;
        node.arrow.visible = showArrow;
        if (showArrow) {
            const ang = Math.atan2(node.x - meGroup.position.x, node.z - meGroup.position.z);
            const dist = Math.hypot(node.x - meGroup.position.x, node.z - meGroup.position.z);
            node.arrow.position.set(meGroup.position.x + Math.sin(ang) * 1.45, 0.25, meGroup.position.z + Math.cos(ang) * 1.45);
            node.arrow.rotation.y = ang;
            if (dist < 2.6) {
                document.getElementById('sabotage-btn').innerText = node.isBroken
                    ? `🔧 TAMİR ET: ${node.name} [Q]`
                    : `⚡ SABOTE ET: ${node.name} [Q]`;
            }
        }
    });

    // Mutfak Bölge Hakimi: Mutfak'tan çıkarsan sayaç ANINDA SIFIRLANIR!
    if (currentRoom.name === "MUTFAK") {
        let botsInKitchen = 0;
        npcBots.forEach(b => {
            if (b.knockedTimer <= 0 && getRoomInfoAt(b.actor.rootGroup.position.x, b.actor.rootGroup.position.z).name === "MUTFAK") {
                botsInKitchen++;
            }
        });
        if (botsInKitchen === 0) {
            myKitchenAloneSeconds += delta;
            if (Math.floor(myKitchenAloneSeconds) % 2 === 0) updateMissionUI();
        }
    } else if (myKitchenAloneSeconds > 0) {
        myKitchenAloneSeconds = 0;
        updateMissionUI();
        if (activeMission && activeMission.id === 'turf_king') {
            document.getElementById('heldItemText').innerText = `❌ Mutfak'tan çıktığın için Bölge Hakimi sayacın SIFIRLANDI (0/75 sn)!`;
        }
    }

    let inputX = joyVec.x, inputZ = joyVec.z;
    if (keys['w'] || keys['arrowup']) inputZ -= 1;
    if (keys['s'] || keys['arrowdown']) inputZ += 1;
    if (keys['a'] || keys['arrowleft']) inputX -= 1;
    if (keys['d'] || keys['arrowright']) inputX += 1;

    if (reverseCtrlTimer > 0 && !(activeMission && activeMission.isSaboteur)) {
        inputX *= -1; inputZ *= -1;
    }

    const inputLen = Math.hypot(inputX, inputZ);
    if (inputLen > 1) { inputX /= inputLen; inputZ /= inputLen; }

    if (mySpeedBoostTimer > 0) mySpeedBoostTimer--;
    if (myPuddleCooldown > 0) myPuddleCooldown--;

    let maxSpeed = (isRunning || mySpeedBoostTimer > 0) ? 0.195 : 0.135;
    if (selectedCharKey === 'berlinyo') maxSpeed *= 1.08;
    if ((heldItem && heldItem.weight === 'heavy') || carriedBot) maxSpeed *= (selectedCharKey === 'mertoli' ? 0.85 : 0.72);
    else if (heldItem && heldItem.weight === 'medium') maxSpeed *= 0.85;

    const isFloorSlipperyNow = currentRoom.isSlippery || floodTimer > 0;
    const floorGrip = (isFloorSlipperyNow && selectedCharKey !== 'zaffline') ? 0.055 : 0.22;

    if (mySlipTimer > 0) {
        mySlipTimer--;
        velX *= 0.96; velZ *= 0.96;
        meGroup.rotation.y += 0.32;
        if (mySlipTimer === 0) myActor.hud.redraw(myHp, "", myTeam);
    } else if (myDashTimer <= 0) {
        velX += (inputX * maxSpeed - velX) * floorGrip;
        velZ += (inputZ * maxSpeed - velZ) * floorGrip;
    }

    const speedNow = Math.hypot(velX, velZ);
    const isMoving = speedNow > 0.008;

    if (isMoving) {
        if (canMoveTo(meGroup.position.x + velX, meGroup.position.z)) meGroup.position.x += velX;
        else velX *= -0.4;

        if (canMoveTo(meGroup.position.x, meGroup.position.z + velZ)) meGroup.position.z += velZ;
        else velZ *= -0.4;

        if (mySlipTimer === 0 && myActor.spinTimer <= 0) {
            lastMoveDir = { x: velX / speedNow, z: velZ / speedNow };
            const targetRotY = Math.atan2(velX, velZ);
            meGroup.rotation.y = lerpAngle(meGroup.rotation.y, targetRotY, isFloorSlipperyNow ? 0.12 : 0.24);
        }

        myActor.walkPhase += delta * (isRunning ? 17 : 13);
        myActor.walkIntensity += (1.0 - myActor.walkIntensity) * 0.22;
        meGroup.position.y = Math.abs(Math.sin(myActor.walkPhase)) * 0.08;
    } else {
        myActor.walkIntensity *= 0.82;
        meGroup.position.y = 0;
    }

    if (myActor.spinTimer > 0) {
        myActor.spinTimer--;
        meGroup.rotation.y += 0.45;
    }

    if (heldItem || carriedBot) {
        const pt = getPlacementTarget();
        placementPreview.position.set(pt.x, 0.04, pt.z);
        placementPreview.rotation.y = pt.rotY;
        prevPlane.material.color.setHex(pt.snappedToDoor ? 0xffb800 : 0x80ed99);
    }

    slipperyPuddles.forEach(puddle => {
        if (selectedCharKey !== 'zaffline' && myShieldTimer === 0 && mySlipTimer === 0 && myPuddleCooldown === 0 && speedNow > 0.07) {
            const dMe = Math.hypot(meGroup.position.x - puddle.x, meGroup.position.z - puddle.z);
            if (dMe < puddle.radius) {
                mySlipTimer = 55; myPuddleCooldown = 140;
                velX = lastMoveDir.x * 0.24; velZ = lastMoveDir.z * 0.24;
                const slipMsg = puddle.style === 'oil' ? "YAĞDA KAYDI! 🛢️" : (puddle.style === 'foam' ? "KÖPÜKTE KAYDI! 🫧" : "SUDA KAYDI! 🌊");
                myActor.hud.redraw(myHp, slipMsg, myTeam);
                spawnHealVisualEffect(meGroup.position.x, meGroup.position.z, 0x00d2ff);
                if (heldItem) {
                    heldItem.vx = lastMoveDir.x * 0.35; heldItem.vz = lastMoveDir.z * 0.35; heldItem.vy = 0.18;
                    heldItem.isThrown = true; heldItem = null; syncActionButtonsUI();
                }
            }
        }

        npcBots.forEach(bot => {
            if (bot.knockedTimer <= 0 && bot.staggerTimer <= 0 && bot.puddleCooldown <= 0 && bot !== carriedBot) {
                const bPos = bot.actor.rootGroup.position;
                if (bot.hp > 65 && Math.hypot(bPos.x - puddle.x, bPos.z - puddle.z) < puddle.radius) {
                    bot.staggerTimer = 55; bot.puddleCooldown = 160;
                    bot.knockbackVx = bot.vx * 3.0; bot.knockbackVz = bot.vz * 3.0;
                    bot.actor.hud.redraw(bot.hp, "KAYIP DÜŞTÜ! 🧼", bot.team);
                    spawnHealVisualEffect(bPos.x, bPos.z, 0x00d2ff);
                }
            }
        });
    });

    const targetCarryState = (heldItem || carriedBot) ? 1.0 : 0.0;
    myActor.armRaiseRatio += (targetCarryState - myActor.armRaiseRatio) * 0.18;

    let postureTiltX = 0, postureTiltZ = 0;
    if (mySlipTimer > 0) {
        postureTiltX = -0.45; postureTiltZ = Math.sin(now * 25) * 0.25;
    } else if (myActor.pickupBendTimer > 0) {
        postureTiltX = Math.sin((myActor.pickupBendTimer / 18) * Math.PI) * 0.55;
        myActor.pickupBendTimer--;
    } else if (carriedBot) {
        postureTiltX = 0.14; postureTiltZ = Math.sin(myActor.walkPhase) * 0.08 * myActor.walkIntensity;
    } else if (heldItem && heldItem.weight === 'heavy') {
        postureTiltX = -0.18; postureTiltZ = Math.sin(myActor.walkPhase) * 0.09 * myActor.walkIntensity;
    } else if (heldItem) {
        postureTiltX = -0.08;
    }

    if (myActor.punchTimer > 0) {
        postureTiltX += Math.sin((myActor.punchTimer / 14) * Math.PI) * 0.35;
        myActor.punchTimer--;
    }

    myActor.bodyPostureGroup.rotation.x = postureTiltX;
    myActor.bodyPostureGroup.rotation.z = postureTiltZ;
    animateActorVertices(myActor, now);

    // Şifa İstasyonları
    healStations.forEach(st => {
        st.steamParticles.forEach((p, idx) => {
            p.visible = st.cooldownTimer === 0;
            p.position.y = 1.3 + ((now * 0.8 + idx * 0.35) % 1.0);
        });

        if (st.cooldownTimer > 0) {
            st.cooldownTimer--;
            if (st.cooldownTimer % 30 === 0) st.banner.updateBanner(false, Math.ceil(st.cooldownTimer / 60));
            if (st.cooldownTimer === 0) {
                st.isSabotaged = false;
                st.auraRing.material.color.setHex(0x80ed99);
                st.banner.updateBanner(true, 0);
            }
            return;
        }

        const pulse = 1 + Math.sin(now * 5) * 0.08;
        st.auraRing.scale.set(pulse, pulse, 1);

        const distMe = Math.hypot(meGroup.position.x - st.x, meGroup.position.z - st.z);
        if (distMe < 2.25 && (myHp < 100 || st.speedBoost > 0 || activeMission.id === 'tea_monopoly')) {
            const bonus = selectedCharKey === 'madik_osman' ? 10 : 0;
            myHp = Math.min(100, myHp + st.heal + bonus);
            if (st.speedBoost > 0) mySpeedBoostTimer = st.speedBoost;
            myHealsUsedCount++;
            updateMissionUI();
            myActor.hud.redraw(myHp, `+${st.heal + bonus} HP ŞİFA!`, myTeam);
            spawnHealVisualEffect(meGroup.position.x, meGroup.position.z);
            st.cooldownTimer = st.maxCooldown;
            st.isSabotaged = false;
            st.auraRing.material.color.setHex(0xe63946);
            st.banner.updateBanner(false, Math.ceil(st.maxCooldown / 60));
            document.getElementById('heldItemText').innerText = `🍵 ${st.title} İçildi! (Canın: ${myHp} HP)`;
            return;
        }

        for (const bot of npcBots) {
            if (bot.knockedTimer <= 0 && bot.hp < 85 && bot !== carriedBot) {
                const distBot = Math.hypot(bot.actor.rootGroup.position.x - st.x, bot.actor.rootGroup.position.z - st.z);
                if (distBot < 2.35) {
                    if (st.isSabotaged) {
                        bot.hp = 0; bot.knockedTimer = 420;
                        bot.actor.dizzyStars.visible = true;
                        bot.actor.hud.redraw(0, "ZEHİRLENDİ! ☠️", bot.team);
                        document.getElementById('heldItemText').innerText = `🕵️‍♂️ TUZAK İŞLEDİ! ${bot.name} ilaçlı Kaçak Çay'ı içip bayıldı!`;
                    } else {
                        bot.hp = Math.min(100, bot.hp + st.heal);
                        bot.actor.hud.redraw(bot.hp, `+${st.heal} HP İÇTİ! 🍵`, bot.team);
                        spawnHealVisualEffect(bot.actor.rootGroup.position.x, bot.actor.rootGroup.position.z);
                    }
                    st.isSabotaged = false;
                    st.cooldownTimer = st.maxCooldown;
                    st.auraRing.material.color.setHex(0xe63946);
                    st.banner.updateBanner(false, Math.ceil(st.maxCooldown / 60));
                    break;
                }
            }
        }
    });

    for (let i = healPopEffects.length - 1; i >= 0; i--) {
        const eff = healPopEffects[i];
        eff.life--;
        eff.mesh.position.y += 0.05;
        eff.mesh.scale.multiplyScalar(eff.scaleMult || 1.03);
        eff.mesh.material.opacity = eff.life / 36;
        if (eff.life <= 0) { scene.remove(eff.mesh); healPopEffects.splice(i, 1); }
    }

    if (heldItem) {
        heldItem.liftProgress = Math.min(1, heldItem.liftProgress + 0.12);
        const forwardOffset = heldItem.weight === 'heavy' ? 0.78 : 0.65;
        const holdHeight = heldItem.weight === 'heavy' ? (FIXED_CHAR_HEIGHT * 0.52) : (FIXED_CHAR_HEIGHT * 0.46);
        const handX = meGroup.position.x + Math.sin(meGroup.rotation.y) * forwardOffset;
        const handZ = meGroup.position.z + Math.cos(meGroup.rotation.y) * forwardOffset;
        const handY = meGroup.position.y + (holdHeight * heldItem.liftProgress) + Math.sin(myActor.walkPhase) * 0.05 * myActor.walkIntensity;
        heldItem.group.position.set(handX, handY, handZ);
        heldItem.group.rotation.y = meGroup.rotation.y;
        heldItem.group.rotation.x = -postureTiltX * 0.6;
    }

    if (carriedBot) {
        const cGroup = carriedBot.actor.rootGroup;
        const cPosture = carriedBot.actor.bodyPostureGroup;
        const cHolder = carriedBot.actor.modelHolder;
        const isStruggling = carriedBot.knockedTimer < 120;
        const struggleShake = isStruggling ? Math.sin(now * 38) * 0.18 : 0;
        const rightVecX = Math.cos(meGroup.rotation.y) * 0.22;
        const rightVecZ = -Math.sin(meGroup.rotation.y) * 0.22;
        const shoulderY = meGroup.position.y + FIXED_CHAR_HEIGHT * 0.62 + Math.abs(Math.sin(myActor.walkPhase)) * 0.06 * myActor.walkIntensity;
        cGroup.position.set(meGroup.position.x + rightVecX, shoulderY, meGroup.position.z + rightVecZ);
        cGroup.rotation.y = meGroup.rotation.y;
        cHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
        cPosture.rotation.set(0.25 + struggleShake, 0, Math.PI / 2 + struggleShake);
        animateActorVertices(carriedBot.actor, now);
    }

    worldItems.forEach(item => {
        if (item.isThrown) {
            const nx = item.group.position.x + item.vx, nz = item.group.position.z + item.vz;
            if (canMoveTo(nx, nz, false, true)) {
                item.group.position.x = nx; item.group.position.z = nz;
            } else {
                item.vx *= -0.45; item.vz *= -0.45;
            }
            item.group.position.y += item.vy; item.vy -= 0.016; item.group.rotation.x += 0.14;

            const dmg = item.weight === 'heavy' ? 40 : (item.weight === 'medium' ? 30 : 20);
            const spd = Math.hypot(item.vx, item.vz) || 1;
            const throwerTeam = item.thrownBy === 'PLAYER' ? myTeam : (item.thrownBy ? item.thrownBy.team : null);

            if (item.thrownBy !== 'PLAYER' && !areTeammates(throwerTeam, myTeam)) {
                const distMe = Math.hypot(meGroup.position.x - item.group.position.x, meGroup.position.z - item.group.position.z);
                if (distMe < 1.35 && myHitCooldown <= 0) {
                    damagePlayer(Math.round(dmg * 0.65), item.vx / spd, item.vz / spd, item.thrownBy ? `${item.thrownBy.name} (${item.name})` : item.name);
                    item.vx *= -0.25; item.vz *= -0.25; item.vy = 0.08;
                }
            }

            npcBots.forEach(bot => {
                if (bot === carriedBot || bot === item.thrownBy) return;
                const dist = Math.hypot(bot.actor.rootGroup.position.x - item.group.position.x, bot.actor.rootGroup.position.z - item.group.position.z);
                if (dist < 1.35 && bot.knockedTimer <= 0 && bot.hitCooldown <= 0) {
                    damageBot(bot, dmg, item.vx / spd, item.vz / spd, item.name, throwerTeam);
                    item.vx *= -0.25; item.vz *= -0.25; item.vy = 0.08;
                }
            });

            if (item.group.position.y <= 0) {
                item.group.position.y = 0; item.group.rotation.x = 0;
                const itemRoom = getRoomInfoAt(item.group.position.x, item.group.position.z);
                const slideKeep = itemRoom.isSlippery ? 0.78 : 0.48;
                item.vx *= slideKeep; item.vz *= slideKeep;
                if (Math.hypot(item.vx, item.vz) < 0.025) {
                    item.isThrown = false;
                    item.thrownBy = null;
                    updateMissionUI();
                }
            }
        }
    });

    // Bot Döngüsü
    npcBots.forEach(bot => {
        const bGroup = bot.actor.rootGroup;
        const bPosture = bot.actor.bodyPostureGroup;
        const bHolder = bot.actor.modelHolder;

        if (bot.hitCooldown > 0) bot.hitCooldown--;
        if (bot.puddleCooldown > 0) bot.puddleCooldown--;
        if (bot.attackCooldown > 0) bot.attackCooldown--;
        if (bot.ultCooldown > 0) bot.ultCooldown--;
        if (bot.actor.punchTimer > 0) bot.actor.punchTimer--;
        if (bot.shieldTimer > 0) {
            bot.shieldTimer--;
            bot.actor.shieldMesh.rotation.y += 0.08;
            if (bot.shieldTimer === 0) bot.actor.shieldMesh.visible = false;
        }
        if (bot.actor.spinTimer > 0) {
            bot.actor.spinTimer--;
            bGroup.rotation.y += 0.45;
        }

        if (bot.isThrownBot) {
            const nx = bGroup.position.x + bot.throwVx, nz = bGroup.position.z + bot.throwVz;
            const allowOverRail = bGroup.position.y > 0.7 || (nz > 15.0 && nx >= -1.5 && nx <= 6.5);
            if (canMoveTo(nx, nz, allowOverRail)) {
                bGroup.position.x = nx; bGroup.position.z = nz;
            } else {
                bot.throwVx *= -0.45; bot.throwVz *= -0.45;
            }
            bGroup.position.y += bot.throwVy; bot.throwVy -= 0.016;
            bPosture.rotation.x += 0.18; bPosture.rotation.z = Math.PI / 2;

            if (bGroup.position.z > 16.6 && bGroup.position.x >= -1.8 && bGroup.position.x <= 6.8) {
                if (bGroup.position.y < -3.5) {
                    myThrowOutCount++;
                    if (currentMode === 'team') {
                        if (bot.team === 'RED') blueTeamScore++;
                        else if (bot.team === 'BLUE') redTeamScore++;
                        updateTeamScoreUI();
                    }
                    updateMissionUI();
                    document.getElementById('heldItemText').innerText = `🏆 ${bot.name} DAR TERASTAN AŞAĞI ATILDI!`;
                    bGroup.position.set(bot.origX, 0, bot.origZ);
                    bPosture.rotation.set(0, 0, 0); bHolder.position.set(0, 0, 0);
                    bot.hp = 100; bot.knockedTimer = 0; bot.isThrownBot = false;
                    bot.actor.dizzyStars.visible = false; bot.actor.hud.redraw(100, "", bot.team);
                }
                return;
            }

            if (bGroup.position.y <= 0) {
                bGroup.position.y = 0; bot.throwVx *= 0.5; bot.throwVz *= 0.5;
                if (Math.hypot(bot.throwVx, bot.throwVz) < 0.03) {
                    bot.isThrownBot = false; bPosture.rotation.set(0, 0, 0); bHolder.position.set(0, 0, 0);
                }
            }
            return;
        }

        if (bot.knockedTimer > 0) {
            bot.knockedTimer--;
            bot.actor.dizzyStars.rotation.y += 0.09;
            if (bot.knockedTimer % 15 === 0) {
                const secLeft = (bot.knockedTimer / 60).toFixed(1);
                bot.actor.hud.redraw(0, bot.knockedTimer < 120 ? `ÇIRPINIYOR ${secLeft}s!` : `BAYGIN ${secLeft}s`, bot.team);
            }
            if (bot !== carriedBot) {
                bHolder.position.set(0, 0, 0); bPosture.rotation.x = 0;
                bPosture.rotation.z += (Math.PI / 2 - bPosture.rotation.z) * 0.22;
            }
            if (bot.knockedTimer === 0) {
                bot.hp = 55;
                bot.actor.isLimp = false; bot.actor.dizzyStars.visible = false;
                bHolder.position.set(0, 0, 0); bPosture.rotation.set(0, 0, 0);
                animateActorVertices(bot.actor, now);
                bot.actor.hud.redraw(bot.hp, "🍵 ÇAYA KOŞUYOR!", bot.team);
                if (carriedBot === bot) {
                    bGroup.position.set(meGroup.position.x - lastMoveDir.x * 1.4, 0, meGroup.position.z - lastMoveDir.z * 1.4);
                    velX = -lastMoveDir.x * 0.25; velZ = -lastMoveDir.z * 0.25;
                    carriedBot = null; syncActionButtonsUI();
                }
            }
            return;
        }

        if (bot === carriedBot) return;

        const botRoom = getRoomInfoAt(bGroup.position.x, bGroup.position.z);
        const knockDecay = botRoom.isSlippery ? 0.91 : 0.82;

        if (Math.hypot(bot.knockbackVx, bot.knockbackVz) > 0.01) {
            if (canMoveTo(bGroup.position.x + bot.knockbackVx, bGroup.position.z)) bGroup.position.x += bot.knockbackVx;
            if (canMoveTo(bGroup.position.x, bGroup.position.z + bot.knockbackVz)) bGroup.position.z += bot.knockbackVz;
            bot.knockbackVx *= knockDecay; bot.knockbackVz *= knockDecay;
        }

        if (bot.staggerTimer > 0) {
            bot.staggerTimer--;
            bPosture.rotation.x = -0.38 * Math.sin((bot.staggerTimer / 25) * Math.PI);
            bPosture.rotation.z = Math.sin(now * 25) * 0.22;
            if (bot.staggerTimer === 0) {
                bPosture.rotation.set(0, 0, 0);
                bot.actor.hud.redraw(bot.hp, bot.hp <= 65 ? "🍵 ÇAYA KOŞUYOR!" : "", bot.team);
            }
            return;
        }

        bot.actor.armRaiseRatio += ((bot.heldItem ? 1.0 : 0.0) - bot.actor.armRaiseRatio) * 0.2;
        if (bot.heldItem) {
            const hx = bGroup.position.x + Math.sin(bGroup.rotation.y) * 0.68;
            const hz = bGroup.position.z + Math.cos(bGroup.rotation.y) * 0.68;
            bot.heldItem.group.position.set(hx, FIXED_CHAR_HEIGHT * 0.48, hz);
            bot.heldItem.group.rotation.y = bGroup.rotation.y;
        }

        let hasTarget = false;
        let moveSpeed = 0.082;

        if (bot.hp <= 65) {
            let bestSt = null, minStDist = 999;
            healStations.forEach(st => {
                if (st.cooldownTimer === 0) {
                    const d = Math.hypot(st.x - bGroup.position.x, st.z - bGroup.position.z);
                    if (d < minStDist) { minStDist = d; bestSt = st; }
                }
            });
            if (bestSt) {
                hasTarget = true;
                moveSpeed = 0.115;
                const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, bestSt.x, bestSt.z, bestSt.room);
                const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z;
                const dist = Math.hypot(dx, dz) || 1;
                bot.vx = (dx / dist) * moveSpeed;
                bot.vz = (dz / dist) * moveSpeed;
            }
        }

        let enemyX = null, enemyZ = null, enemyRoom = null, enemyObj = null, isEnemyPlayer = false;

        if (!hasTarget) {
            if (alarmTargetType === 'PLAYER' && !areTeammates(bot.team, myTeam)) {
                enemyX = meGroup.position.x; enemyZ = meGroup.position.z;
                enemyRoom = currentRoom.name; isEnemyPlayer = true;
                moveSpeed = 0.11;
            } else if (alarmTargetType === 'BOT' && alarmTargetBot && alarmTargetBot !== bot && alarmTargetBot.knockedTimer <= 0 && !areTeammates(bot.team, alarmTargetBot.team)) {
                enemyX = alarmTargetBot.actor.rootGroup.position.x;
                enemyZ = alarmTargetBot.actor.rootGroup.position.z;
                enemyRoom = getRoomInfoAt(enemyX, enemyZ).name;
                enemyObj = alarmTargetBot;
                moveSpeed = 0.11;
            } else {
                let minEnemyDist = 11.5;
                if (!areTeammates(bot.team, myTeam)) {
                    const dMe = Math.hypot(meGroup.position.x - bGroup.position.x, meGroup.position.z - bGroup.position.z);
                    if (dMe < minEnemyDist) {
                        minEnemyDist = dMe;
                        enemyX = meGroup.position.x; enemyZ = meGroup.position.z;
                        enemyRoom = currentRoom.name; isEnemyPlayer = true;
                    }
                }
                npcBots.forEach(other => {
                    if (other !== bot && other.knockedTimer <= 0 && !areTeammates(bot.team, other.team)) {
                        const dO = Math.hypot(other.actor.rootGroup.position.x - bGroup.position.x, other.actor.rootGroup.position.z - bGroup.position.z);
                        if (dO < minEnemyDist) {
                            minEnemyDist = dO;
                            enemyX = other.actor.rootGroup.position.x;
                            enemyZ = other.actor.rootGroup.position.z;
                            enemyRoom = getRoomInfoAt(enemyX, enemyZ).name;
                            enemyObj = other; isEnemyPlayer = false;
                        }
                    }
                });
            }

            if (!bot.heldItem && bot.attackCooldown <= 30) {
                for (const it of worldItems) {
                    if (!it.isThrown && !it.isBarricade && it !== heldItem && !npcBots.some(b => b.heldItem === it)) {
                        if (Math.hypot(it.group.position.x - bGroup.position.x, it.group.position.z - bGroup.position.z) < 2.1) {
                            bot.heldItem = it;
                            break;
                        }
                    }
                }
            }

            if (enemyX !== null) {
                hasTarget = true;
                const distToEnemy = Math.hypot(enemyX - bGroup.position.x, enemyZ - bGroup.position.z);
                const dirX = (enemyX - bGroup.position.x) / (distToEnemy || 1);
                const dirZ = (enemyZ - bGroup.position.z) / (distToEnemy || 1);

                if (distToEnemy < 3.6 && bot.ultCooldown <= 0) {
                    bot.ultCooldown = 16 * 60;
                    executeCharacterUltimate(false, bot);
                } else if (bot.heldItem && distToEnemy < 7.5 && botRoom.name === enemyRoom && bot.attackCooldown <= 0) {
                    const thrown = bot.heldItem;
                    bot.heldItem = null;
                    bot.actor.punchTimer = 14;
                    bot.attackCooldown = 130;
                    thrown.vx = dirX * 0.45;
                    thrown.vz = dirZ * 0.45;
                    thrown.vy = 0.16;
                    thrown.isThrown = true;
                    thrown.thrownBy = bot;
                    bGroup.rotation.y = Math.atan2(dirX, dirZ);
                } else if (distToEnemy < 2.3 && bot.attackCooldown <= 0) {
                    bot.actor.punchTimer = 14;
                    bot.attackCooldown = 95;
                    bGroup.rotation.y = Math.atan2(dirX, dirZ);
                    if (isEnemyPlayer) {
                        damagePlayer(14, dirX, dirZ, bot.name);
                    } else if (enemyObj) {
                        damageBot(enemyObj, 20, dirX, dirZ, `${bot.name} Yumruğu`, bot.team);
                    }
                } else {
                    const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, enemyX, enemyZ, enemyRoom);
                    const ndx = nextPt.x - bGroup.position.x, ndz = nextPt.z - bGroup.position.z;
                    const ndist = Math.hypot(ndx, ndz) || 1;
                    bot.vx = (ndx / ndist) * moveSpeed;
                    bot.vz = (ndz / ndist) * moveSpeed;
                }
            }
        }

        if (!hasTarget) {
            bot.timer--;
            if (bot.timer <= 0) {
                bot.vx = (Math.random() - 0.5) * 0.08;
                bot.vz = (Math.random() - 0.5) * 0.08;
                bot.timer = 65 + Math.floor(Math.random() * 75);
            }
        }

        bHolder.position.set(0, 0, 0);
        bPosture.rotation.x = bot.actor.punchTimer > 0 ? 0.32 : 0;
        bPosture.rotation.z = hasTarget ? Math.sin(bot.actor.walkPhase) * 0.08 : 0;

        let moved = false;
        if (canMoveTo(bGroup.position.x + bot.vx, bGroup.position.z)) {
            bGroup.position.x += bot.vx; moved = true;
        } else if (!hasTarget) {
            bot.vx *= -1;
        }

        if (canMoveTo(bGroup.position.x, bGroup.position.z + bot.vz)) {
            bGroup.position.z += bot.vz; moved = true;
        } else if (!hasTarget) {
            bot.vz *= -1;
        }

        if (moved) {
            if (bot.actor.spinTimer <= 0) {
                bGroup.rotation.y = lerpAngle(bGroup.rotation.y, Math.atan2(bot.vx, bot.vz), 0.18);
            }
            bot.actor.walkPhase += delta * (hasTarget ? 14 : 11);
            bot.actor.walkIntensity = 0.9;
            animateActorVertices(bot.actor, now);
        }
    });

    // Kapıların yaklaşan oyuncuya/bota göre otomatik açılması
    doors.forEach(d => {
        let near = Math.hypot(meGroup.position.x - d.centerX, meGroup.position.z - d.centerZ) < 2.8;
        if (!near) {
            for (const b of npcBots) {
                if (Math.hypot(b.actor.rootGroup.position.x - d.centerX, b.actor.rootGroup.position.z - d.centerZ) < 2.6) {
                    near = true; break;
                }
            }
        }
        d.targetAngle = near ? -Math.PI * 0.55 : 0;
        d.currentAngle += (d.targetAngle - d.currentAngle) * 0.15;
        d.pivot.rotation.y = d.currentAngle;
    });

    // Üst HUD Oda ve Zemin Etiketi
    let surfaceLabel = 'AHŞAP PARKE 🪵';
    if (currentRoom.slipLabel) {
        surfaceLabel = currentRoom.slipLabel;
    } else if (floodTimer > 0) {
        surfaceLabel = 'SABOTAJ: ISLAK ZEMİN 🌊';
    } else if (currentRoom.floorType === 'tile') {
        surfaceLabel = 'KURU SERAMİK';
    }
    document.getElementById('currentRoomName').innerText = `${currentRoom.name} (${surfaceLabel})`;
    mySpotLight.position.set(meGroup.position.x, 8.5, meGroup.position.z + 3);

    // KAMERA TAKİP KODU (Karakterini yumuşakça takip eder!)
    camera.position.x += (meGroup.position.x - camera.position.x) * 0.12;
    camera.position.y = FIXED_CAM_DIST * 1.02;
    camera.position.z += (meGroup.position.z + FIXED_CAM_DIST - camera.position.z) * 0.12;
    camera.lookAt(meGroup.position.x, 1.1, meGroup.position.z);

    renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});