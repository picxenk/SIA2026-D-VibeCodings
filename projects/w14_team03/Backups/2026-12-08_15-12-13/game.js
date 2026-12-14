/*
 * 「먼저 문에 닿는 사람」 게임 엔진
 * - 무궁화 꽃이 피었습니다를 2인 대칭 경쟁으로 재해석.
 * - 두 사람이 같은 화면에서 각자 캐릭터를 조작해 먼저 문에 닿으면 승리.
 * - 공유되는 호랑이 시선 + 각자 1회 미끼(도깨비불)로 견제.
 * - 브라우저(window)와 Node(module.exports) 양쪽에서 쓸 수 있게 작성.
 */
(function (global) {
  'use strict';

  var CFG = {
    goal: 100,             // 문까지 거리(%)
    speed: 10,             // 이동 속도 (%/sec)
    timeLimit: 30,         // 제한 시간(초)
    gazeIntervalMin: 3.2,  // 호랑이 시선 간격
    gazeIntervalMax: 4.6,
    telegraph: 1.8,        // "무궁화 꽃이 피었습니다" 예고 시간
    gazeDur: 1.0,          // 호랑이가 실제로 보는 시간
    knockback: 11,         // 공유 시선에 걸렸을 때 뒤로 밀림(%)
    stun: 0.6,             // 걸린 뒤 못 움직이는 시간
    privateWarn: 0.5,      // 미끼 경고 시간
    privateDur: 1.0,       // 미끼가 상대를 보는 시간
    privateKnockback: 9,
    privateStun: 0.5,
    sabotageUses: 1,       // 1인당 미끼 개수
    seriesToWin: 2,        // 3판 2선승 (UI에서 사용)
    fateReveal: 2.6,       // 먼저 도착한 뒤 운명 공개까지
    fateWinProb: 0.5       // 먼저 도착한 사람이 이길 확률
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rand(g, lo, hi) {
    return lo + (hi - lo) * g.rng();
  }

  function pushEvent(g, type, text) {
    g.events.push({ t: g.now, type: type, text: text });
    if (g.events.length > 24) g.events.shift();
  }

  function createGame(seed) {
    return {
      cfg: CFG,
      rng: mulberry32((seed == null ? Date.now() : seed) >>> 0),
      now: 0,
      running: true,
      endKind: null,   // 'goal' | 'time' | 'fate'
      winner: null,    // 'p1' | 'p2' | 'draw'
      endTime: null,
      fate: null,      // { first, result, startedAt, revealAt }
      p1: { pos: 0, moving: false, stunUntil: -1, flash: 0, sabotage: CFG.sabotageUses, sabotageFlash: 0 },
      p2: { pos: 0, moving: false, stunUntil: -1, flash: 0, sabotage: CFG.sabotageUses, sabotageFlash: 0 },
      gazes: [],
      privates: [],
      nextGazeAt: 2.5,
      stats: {
        p1Hits: 0,
        p2Hits: 0,
        p1Sabotage: 0,
        p2Sabotage: 0
      },
      events: []
    };
  }

  function movePlayer(g, p, dir, dt) {
    if (g.now < p.stunUntil) {
      p.moving = false;
      return;
    }
    p.moving = dir !== 0;
    if (p.moving) {
      p.pos = Math.max(0, Math.min(CFG.goal, p.pos + dir * CFG.speed * dt));
    }
  }

  function hitPlayer(g, key, amount, stunTime) {
    var p = g[key];
    p.pos = Math.max(0, p.pos - amount);
    p.stunUntil = g.now + stunTime;
    p.flash = 0.7;
    g.stats[key + 'Hits']++;
  }

  function useSabotage(g, who) {
    if (!g.running) return false;
    if (g.fate) return false;
    if (who !== 'p1' && who !== 'p2') return false;
    var p = g[who];
    if (p.sabotage <= 0) return false;

    p.sabotage--;
    p.sabotageFlash = 0.6;
    g.stats[who + 'Sabotage']++;

    var target = who === 'p1' ? 'p2' : 'p1';
    var start = g.now + CFG.privateWarn;
    g.privates.push({
      target: target,
      owner: who,
      warnStart: g.now,
      start: start,
      end: start + CFG.privateDur,
      hit: false,
      sprouted: false,
      warned: false
    });
    pushEvent(g, 'sabotage', (who === 'p1' ? 'P1' : 'P2') + ' 미끼');
    return true;
  }

  function endGame(g, kind, winner) {
    if (!g.running) return;
    g.running = false;
    g.endKind = kind;
    g.winner = winner;
    g.endTime = g.now;
    pushEvent(g, 'end', winner === 'draw' ? '무승부' : winner.toUpperCase() + ' 승');
  }

  function tick(g, dt, input) {
    if (!g.running) return;
    if (!dt || dt <= 0) return;
    dt = Math.min(dt, 0.08);
    input = input || {};

    g.now += dt;

    // 운명의 문 연출 중에는 경주를 멈추고 결과를 기다린다.
    if (g.fate) {
      g.p1.moving = false;
      g.p2.moving = false;
      if (g.now >= g.fate.revealAt) {
        var fw = g.fate.result === 'win' ? g.fate.first : (g.fate.first === 'p1' ? 'p2' : 'p1');
        endGame(g, 'fate', fw);
      }
      return;
    }

    // 1) 다음 공유 시선 예약
    while (g.now >= g.nextGazeAt) {
      var start = g.now + CFG.telegraph;
      g.gazes.push({
        start: start,
        end: start + CFG.gazeDur,
        hit1: false,
        hit2: false,
        sprouted: false
      });
      g.nextGazeAt = start + rand(g, CFG.gazeIntervalMin, CFG.gazeIntervalMax);
    }

    // 2) 이동
    movePlayer(g, g.p1, input.p1Dir || 0, dt);
    movePlayer(g, g.p2, input.p2Dir || 0, dt);

    // 3) 공유 시선 판정
    for (var i = 0; i < g.gazes.length; i++) {
      var gz = g.gazes[i];
      if (!gz.sprouted && g.now >= gz.start) {
        gz.sprouted = true;
        pushEvent(g, 'gaze', '무궁화 꽃이 피었습니다!');
      }
      if (g.now >= gz.start && g.now <= gz.end) {
        if (!gz.hit1 && g.p1.moving) { gz.hit1 = true; hitPlayer(g, 'p1', CFG.knockback, CFG.stun); pushEvent(g, 'hit', 'P1 발각'); }
        if (!gz.hit2 && g.p2.moving) { gz.hit2 = true; hitPlayer(g, 'p2', CFG.knockback, CFG.stun); pushEvent(g, 'hit', 'P2 발각'); }
      }
    }

    // 4) 미끼 판정
    for (var j = 0; j < g.privates.length; j++) {
      var pv = g.privates[j];
      if (!pv.warned && g.now >= pv.warnStart) {
        pv.warned = true;
        pushEvent(g, 'private', (pv.target === 'p1' ? 'P1' : 'P2') + ' 도깨비불!');
      }
      if (g.now >= pv.start && g.now <= pv.end && !pv.hit) {
        var target = g[pv.target];
        if (target.moving) {
          pv.hit = true;
          hitPlayer(g, pv.target, CFG.privateKnockback, CFG.privateStun);
          pushEvent(g, 'hit', (pv.target === 'p1' ? 'P1' : 'P2') + ' 미끼에 걸림');
        }
      }
    }

    // 5) 연출/정리
    g.p1.flash = Math.max(0, g.p1.flash - dt);
    g.p2.flash = Math.max(0, g.p2.flash - dt);
    g.p1.sabotageFlash = Math.max(0, g.p1.sabotageFlash - dt);
    g.p2.sabotageFlash = Math.max(0, g.p2.sabotageFlash - dt);
    g.gazes = g.gazes.filter(function (z) { return g.now <= z.end + 2; });
    g.privates = g.privates.filter(function (z) { return g.now <= z.end + 2; });

    // 6) 종료 판정
    var p1Done = g.p1.pos >= CFG.goal;
    var p2Done = g.p2.pos >= CFG.goal;
    if (p1Done || p2Done) {
      var first;
      if (p1Done && p2Done) {
        first = Math.abs(g.p1.pos - g.p2.pos) < 0.001
          ? (g.rng() < 0.5 ? 'p1' : 'p2')
          : (g.p1.pos > g.p2.pos ? 'p1' : 'p2');
      } else {
        first = p1Done ? 'p1' : 'p2';
      }
      g.fate = {
        first: first,
        result: g.rng() < CFG.fateWinProb ? 'win' : 'lose',
        startedAt: g.now,
        revealAt: g.now + CFG.fateReveal
      };
      pushEvent(g, 'fate', '운명의 문');
    } else if (g.now >= CFG.timeLimit) {
      if (Math.abs(g.p1.pos - g.p2.pos) < 0.001) endGame(g, 'time', 'draw');
      else endGame(g, 'time', g.p1.pos > g.p2.pos ? 'p1' : 'p2');
    }
  }

  var API = {
    CFG: CFG,
    createGame: createGame,
    tick: tick,
    useSabotage: useSabotage
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  } else {
    global.GameEngine = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
