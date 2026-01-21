
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GameStatus, DifficultySettings, MathProblem } from './types';
import { ASSETS, GAME_CONFIG } from './constants';
import { generateProblem } from './utils/mathGenerator';

const Game: React.FC = () => {
  const [status, setStatus] = useState<GameStatus>(GameStatus.MENU);
  const [score, setScore] = useState(0);
  const [settings, setSettings] = useState<DifficultySettings>({ digits: 1, timeLimit: 7 });
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [distanceProgress, setDistanceProgress] = useState(0); 

  // Refs para el motor de física y animación
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const starsRef = useRef<{x: number, y: number, s: number}[]>([]);
  const scrollRef = useRef(0);
  const currentVelocityRef = useRef(GAME_CONFIG.BASE_MIN_SPEED);
  
  // Ref para rastrear si el objetivo ha sido alcanzado visualmente
  const targetReachedRef = useRef(false);

  // Pre-load images to avoid flickering and constructor errors in loop
  const playerImgRef = useRef<HTMLImageElement>(new Image());
  const targetShipImgRef = useRef<HTMLImageElement>(new Image());
  const targetReachedImgRef = useRef<HTMLImageElement>(new Image());

  useEffect(() => {
    playerImgRef.current.src = ASSETS.PLAYER_SHIP;
    targetShipImgRef.current.src = ASSETS.TARGET_SHIP;
    targetReachedImgRef.current.src = ASSETS.TARGET_REACHED;

    const stars = [];
    for(let i=0; i<200; i++) {
        stars.push({
            x: Math.random() * window.innerWidth,
            y: Math.random() * window.innerHeight,
            s: Math.random() * 2 + 0.5
        });
    }
    starsRef.current = stars;
  }, []);

  const startNewGame = useCallback(() => {
    setScore(0);
    setDistanceProgress(0);
    targetReachedRef.current = false;
    currentVelocityRef.current = GAME_CONFIG.BASE_MIN_SPEED;
    setProblem(generateProblem(settings.digits));
    setTimeLeft(settings.timeLimit);
    setStatus(GameStatus.PLAYING);
    setShowSettings(false);
  }, [settings]);

  const nextProblem = useCallback(() => {
    setProblem(generateProblem(settings.digits));
    setTimeLeft(settings.timeLimit);
  }, [settings]);

  const handlePenalty = useCallback(() => {
    if (targetReachedRef.current) return;
    
    setScore(prev => {
      const newScore = Math.max(0, prev - 1);
      setDistanceProgress(newScore / GAME_CONFIG.WINS_REQUIRED);
      return newScore;
    });
    
    currentVelocityRef.current *= 0.4; 
    nextProblem();
  }, [nextProblem]);

  const handleAnswer = (val: number) => {
    if (status !== GameStatus.PLAYING || targetReachedRef.current) return;

    if (val === problem?.answer) {
      const newScore = score + 1;
      setScore(newScore);
      
      const powerBoost = GAME_CONFIG.ACCELERATION * (1 + (newScore / GAME_CONFIG.WINS_REQUIRED));
      currentVelocityRef.current = Math.min(GAME_CONFIG.MAX_BOOST_SPEED, currentVelocityRef.current + powerBoost);
      
      const newProgress = newScore / GAME_CONFIG.WINS_REQUIRED;
      setDistanceProgress(newProgress);
      
      if (newScore >= GAME_CONFIG.WINS_REQUIRED) {
        targetReachedRef.current = true;
        setProblem(null); // Quitar el problema actual
        // Pequeña pausa para ver la nave alcanzando el objetivo y cambiando la imagen
        setTimeout(() => setStatus(GameStatus.WON), 1200);
      } else {
        nextProblem();
      }
    } else {
      handlePenalty();
    }
  };

  const animate = useCallback(() => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dynamicBaseSpeed = targetReachedRef.current 
      ? 0 
      : GAME_CONFIG.BASE_MIN_SPEED + (score * GAME_CONFIG.PROXIMITY_MULTIPLIER);
    
    if (currentVelocityRef.current > dynamicBaseSpeed) {
        currentVelocityRef.current *= GAME_CONFIG.FRICTION;
    } else {
        currentVelocityRef.current += (dynamicBaseSpeed - currentVelocityRef.current) * 0.1;
    }

    scrollRef.current += currentVelocityRef.current;

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const stretch = currentVelocityRef.current * 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1.5;
    
    starsRef.current.forEach(star => {
        star.y = (star.y + currentVelocityRef.current * star.s * 0.2) % canvas.height;
        ctx.beginPath();
        ctx.moveTo(star.x, star.y);
        ctx.lineTo(star.x, star.y + stretch * star.s);
        ctx.stroke();
    });

    if (currentVelocityRef.current > 15) {
        const opacity = Math.min(0.3, (currentVelocityRef.current - 15) / 50);
        const gradient = ctx.createRadialGradient(canvas.width/2, canvas.height/2, 0, canvas.width/2, canvas.height/2, canvas.width/1.2);
        gradient.addColorStop(0, 'transparent');
        gradient.addColorStop(1, `rgba(59, 130, 246, ${opacity})`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const playableWidth = canvas.width * 0.65;
    const centerX = playableWidth / 2;
    
    const shake = (currentVelocityRef.current > 25 && !targetReachedRef.current) 
      ? (Math.random() - 0.5) * (currentVelocityRef.current / 5) 
      : 0;

    // TARGET IMAGE LOGIC
    const targetY = 120 + shake;
    const targetSize = 130 + (Math.sin(Date.now() / 500) * 5);
    
    // Select the correct image object based on state
    const targetImg = targetReachedRef.current ? targetReachedImgRef.current : targetShipImgRef.current;
    
    // Si ha sido alcanzado, brillar
    if (targetReachedRef.current) {
      ctx.shadowBlur = 30;
      ctx.shadowColor = '#fbbf24';
    }
    ctx.drawImage(targetImg, centerX - targetSize/2 + shake, targetY, targetSize, targetSize);
    ctx.shadowBlur = 0;

    // PLAYER POSITION
    const bottomY = canvas.height - 150;
    const playerY = bottomY - (distanceProgress * (bottomY - (targetY + 80)));
    const playerSize = 150;
    
    if (currentVelocityRef.current > 5 && !targetReachedRef.current) {
        ctx.shadowBlur = currentVelocityRef.current;
        ctx.shadowColor = '#3b82f6';
        const engineHeight = 20 + currentVelocityRef.current;
        const grad = ctx.createLinearGradient(centerX, playerY + playerSize, centerX, playerY + playerSize + engineHeight);
        grad.addColorStop(0, '#60a5fa');
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(centerX - 15, playerY + playerSize - 20);
        ctx.lineTo(centerX + 15, playerY + playerSize - 20);
        ctx.lineTo(centerX, playerY + playerSize + engineHeight);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    ctx.drawImage(playerImgRef.current, centerX - playerSize/2 + shake, playerY + shake, playerSize, playerSize);

    requestRef.current = requestAnimationFrame(animate);
  }, [score, distanceProgress, status]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current!);
  }, [animate]);

  useEffect(() => {
    let interval: any;
    if (status === GameStatus.PLAYING && timeLeft > 0 && !targetReachedRef.current) {
      interval = setInterval(() => {
        setTimeLeft(prev => {
            if (prev <= 0.1) {
                handlePenalty();
                return 0;
            }
            return prev - 0.1;
        });
      }, 100);
    }
    return () => clearInterval(interval);
  }, [status, timeLeft, handlePenalty]);

  return (
    <div className="relative w-full h-screen overflow-hidden select-none bg-[#020617] text-white">
      <canvas 
        ref={canvasRef} 
        width={window.innerWidth} 
        height={window.innerHeight}
        className="absolute top-0 left-0"
      />

      <button 
        onClick={() => setShowSettings(true)}
        className="absolute top-6 left-6 z-[60] w-14 h-14 bg-slate-900/90 hover:bg-blue-600 rounded-2xl flex items-center justify-center border border-slate-700 shadow-xl transition-all active:scale-90"
      >
        <i className="fa-solid fa-gear text-2xl text-blue-400"></i>
      </button>

      {status === GameStatus.PLAYING && (
        <div className="absolute top-6 left-28 flex gap-6 z-10">
          <div className="glass-panel px-6 py-2 rounded-2xl border border-blue-500/30 flex flex-col">
             <span className="text-[10px] uppercase tracking-widest text-blue-400 font-bold mb-1">Distancia al Objetivo</span>
             <div className="w-48 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div 
                    className="h-full bg-gradient-to-r from-blue-600 to-cyan-400 transition-all duration-700 shadow-[0_0_15px_#3b82f6]" 
                    style={{ width: `${distanceProgress * 100}%` }}
                />
             </div>
          </div>
          <div className="glass-panel px-6 py-2 rounded-2xl border border-red-500/30 flex flex-col items-center justify-center">
             <span className="text-[10px] uppercase tracking-widest text-red-400 font-bold">Tiempo</span>
             <p className={`text-2xl font-bold orbitron leading-none ${timeLeft < 2 ? 'animate-pulse text-red-500' : 'text-white'}`}>
                {timeLeft.toFixed(1)}s
             </p>
          </div>
        </div>
      )}

      {status === GameStatus.PLAYING && problem && !targetReachedRef.current && (
        <div className="absolute top-0 right-0 h-full w-[35%] max-w-lg z-20 flex items-center p-8">
           <div className="glass-panel w-full p-10 rounded-[2.5rem] border-l-4 border-blue-500 shadow-2xl flex flex-col gap-8">
              <div className="text-center">
                <p className="text-blue-400 text-xs orbitron uppercase tracking-[0.3em] mb-4">Cálculo de Intercepción</p>
                <h2 className="text-8xl font-black orbitron text-white drop-shadow-[0_0_20px_rgba(59,130,246,0.6)]">
                    {problem.question}
                </h2>
              </div>
              
              <div className="flex flex-col gap-4 mt-6">
                {problem.options.map((opt, i) => (
                  <button
                    key={i}
                    onClick={() => handleAnswer(opt)}
                    className="group relative py-6 px-8 bg-slate-800/40 hover:bg-blue-600 border border-blue-500/20 rounded-2xl text-4xl orbitron transition-all hover:-translate-y-1 active:scale-95 text-left flex justify-between items-center overflow-hidden"
                  >
                    <span className="relative z-10">{opt}</span>
                    <i className="fa-solid fa-chevron-right text-xl text-blue-400 opacity-0 group-hover:opacity-100 transition-all"></i>
                  </button>
                ))}
              </div>

              <div className="mt-6 pt-8 border-t border-slate-700/50 grid grid-cols-2 gap-4 text-center">
                <div className="flex flex-col">
                    <span className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">Aciertos</span>
                    <span className="text-xl orbitron text-blue-400">{score}/{GAME_CONFIG.WINS_REQUIRED}</span>
                </div>
                <div className="flex flex-col">
                    <span className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">Velocidad Relativa</span>
                    <span className="text-xl orbitron text-cyan-400">{(currentVelocityRef.current * 100).toFixed(0)} <span className="text-xs">U/s</span></span>
                </div>
              </div>
           </div>
        </div>
      )}

      {(status === GameStatus.MENU || status === GameStatus.WON) && !showSettings && (
        <div className="absolute inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-6">
          <div className="max-w-md w-full glass-panel p-12 rounded-[3rem] text-center border-2 border-blue-500/20">
            {status === GameStatus.MENU ? (
              <>
                <div className="w-20 h-20 bg-blue-600/20 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-blue-500/50">
                    <i className="fa-solid fa-shuttle-space text-4xl text-blue-400"></i>
                </div>
                <h1 className="text-5xl font-black orbitron mb-4 text-white">SPACE<br/><span className="text-blue-500">ACCEL</span></h1>
                <p className="text-slate-400 mb-10">Resuelve rápido para inyectar turbo y alcanzar tu objetivo antes de que escape.</p>
                <button 
                  onClick={startNewGame}
                  className="w-full py-6 bg-blue-600 hover:bg-blue-500 rounded-2xl text-2xl font-bold orbitron transition-all hover:scale-105"
                >
                  INICIAR MOTOR
                </button>
              </>
            ) : (
              <>
                <div className="w-28 h-28 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-8 shadow-[0_0_40px_rgba(34,197,94,0.5)] border-4 border-green-300 overflow-hidden">
                   <img src={ASSETS.TARGET_REACHED} className="w-16 h-16 object-contain filter brightness-0 invert" alt="Success" />
                </div>
                <h2 className="text-5xl font-black orbitron mb-4 text-green-400">OBJETIVO CAPTURADO</h2>
                <p className="text-slate-300 mb-10">Has sincronizado las velocidades con éxito.</p>
                <button onClick={startNewGame} className="w-full py-5 bg-green-600 hover:bg-green-500 rounded-2xl text-xl font-bold orbitron">NUEVA MISIÓN</button>
              </>
            )}
          </div>
        </div>
      )}

      {showSettings && (
        <div className="absolute inset-0 bg-slate-950/95 flex items-center justify-center z-[100] p-6 backdrop-blur-xl">
           <div className="max-w-lg w-full glass-panel p-10 rounded-[3rem] border-2 border-blue-500/30">
              <div className="flex justify-between items-center mb-10">
                <h3 className="text-3xl orbitron text-blue-400">Configuración</h3>
                <button onClick={() => setShowSettings(false)} className="text-slate-500 hover:text-white"><i className="fa-solid fa-xmark text-2xl"></i></button>
              </div>
              
              <div className="space-y-10">
                 <div>
                    <label className="block text-xs uppercase tracking-[0.4em] text-slate-500 mb-6 font-bold">Dificultad (Dígitos)</label>
                    <div className="grid grid-cols-3 gap-4">
                       {[1, 2, 3].map(d => (
                         <button 
                           key={d}
                           onClick={() => setSettings(s => ({...s, digits: d}))}
                           className={`py-4 rounded-2xl border-2 transition-all orbitron ${settings.digits === d ? 'bg-blue-600 border-blue-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-500'}`}
                         >
                            {d} {d === 1 ? 'Dígito' : 'Dígitos'}
                         </button>
                       ))}
                    </div>
                 </div>

                 <div>
                    <div className="flex justify-between items-center mb-6">
                        <label className="block text-xs uppercase tracking-[0.4em] text-slate-500 font-bold">Tiempo Límite</label>
                        <span className="text-blue-400 orbitron text-xl">{settings.timeLimit}s</span>
                    </div>
                    <input 
                        type="range" min="5" max="10" step="1" 
                        value={settings.timeLimit}
                        onChange={(e) => setSettings(s => ({...s, timeLimit: parseInt(e.target.value)}))}
                        className="w-full h-3 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                    />
                 </div>
              </div>

              <div className="mt-12">
                <button 
                    onClick={startNewGame}
                    className="w-full py-5 bg-blue-600 hover:bg-blue-500 rounded-2xl font-bold orbitron text-white shadow-xl transition-transform active:scale-95"
                >
                    GUARDAR Y REINICIAR
                </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default Game;
