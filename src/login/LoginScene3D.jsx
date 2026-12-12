import React, { useRef, useMemo, useEffect, useState, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Environment, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';

const ROLE_SETTINGS = {
  MENTOR: {
    rotZ: 0,
    offsetX: 0,
    offsetY: 0,
    colorBlue: '#7FB0DC',
    colorPearl: '#FFFFFF',
  },
  STUDENT: {
    rotZ: 0.04,
    offsetX: 0.14,
    offsetY: -0.08,
    colorBlue: '#6CB5E8',
    colorPearl: '#F0F9FF',
  },
  HOD: {
    rotZ: -0.04,
    offsetX: -0.12,
    offsetY: 0.10,
    colorBlue: '#8AA2E8',
    colorPearl: '#F5F3FF',
  },
  ADMIN: {
    rotZ: 0.02,
    offsetX: 0.08,
    offsetY: 0.12,
    colorBlue: '#5B9BD5',
    colorPearl: '#F8FAFC',
  },
};

function SatinSphere({
  geometry,
  position,
  scale,
  color,
  roughness = 0.40,
  opacity = 1.0,
  floatSpeed = 1.0,
  floatIntensity = 0.8,
  rotationIntensity = 0.2,
  isFar = false,
}) {
  const matRef = useRef(null);

  return (
    <Float
      speed={floatSpeed}
      rotationIntensity={rotationIntensity}
      floatIntensity={floatIntensity}
    >
      <mesh
        geometry={geometry}
        position={position}
        scale={scale}
      >
        <meshPhysicalMaterial
          ref={matRef}
          color={color}
          roughness={isFar ? 0.48 : roughness}
          metalness={0}
          clearcoat={0.3}
          clearcoatRoughness={0.4}
          sheen={0.6}
          sheenColor={0xffffff}
          transparent={isFar}
          opacity={isFar ? 0.82 : opacity}
        />
      </mesh>
    </Float>
  );
}

function SceneContent({ pointerRef, role = 'MENTOR' }) {
  const groupRef = useRef(null);
  const entranceProgress = useRef(0);
  const currentRotZ = useRef(0);
  const currentOffsetX = useRef(0);
  const currentOffsetY = useRef(0);

  // Reusable sphere geometry for optimal GPU batching and memory
  const sphereGeo = useMemo(() => new THREE.SphereGeometry(1, 64, 64), []);

  useEffect(() => {
    return () => {
      sphereGeo.dispose();
    };
  }, [sphereGeo]);

  const activeRoleConfig = ROLE_SETTINGS[role] || ROLE_SETTINGS.MENTOR;

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    // Smooth entrance scale: 0.85 -> 1.0 over ~1.2s
    if (entranceProgress.current < 1) {
      entranceProgress.current = THREE.MathUtils.damp(entranceProgress.current, 1, 2.2, delta);
      const s = 0.85 + 0.15 * entranceProgress.current;
      groupRef.current.scale.set(s, s, s);
    }

    // Role-reactive smooth position/rotation offset damping (~600ms)
    currentRotZ.current = THREE.MathUtils.damp(currentRotZ.current, activeRoleConfig.rotZ, 3.5, delta);
    currentOffsetX.current = THREE.MathUtils.damp(currentOffsetX.current, activeRoleConfig.offsetX, 3.5, delta);
    currentOffsetY.current = THREE.MathUtils.damp(currentOffsetY.current, activeRoleConfig.offsetY, 3.5, delta);

    // Pointer-driven mouse parallax with damping
    const px = pointerRef?.current?.x ?? 0;
    const py = pointerRef?.current?.y ?? 0;

    // Subtle group tilt and shift
    const targetRotX = -py * 0.12;
    const targetRotY = px * 0.12;
    const targetPosX = px * 0.30 + currentOffsetX.current;
    const targetPosY = py * 0.30 + currentOffsetY.current;

    groupRef.current.rotation.x = THREE.MathUtils.damp(groupRef.current.rotation.x, targetRotX, 3, delta);
    groupRef.current.rotation.y = THREE.MathUtils.damp(groupRef.current.rotation.y, targetRotY, 3, delta);
    groupRef.current.rotation.z = currentRotZ.current;

    groupRef.current.position.x = THREE.MathUtils.damp(groupRef.current.position.x, targetPosX, 3, delta);
    groupRef.current.position.y = THREE.MathUtils.damp(groupRef.current.position.y, targetPosY, 3, delta);
  });

  return (
    <group ref={groupRef}>
      {/* 3 Sky-Blue Spheres */}
      {/* 1. Medium sphere left, overlapping behind the card's left edge */}
      <SatinSphere
        geometry={sphereGeo}
        position={[-3.1, 0.3, -0.6]}
        scale={1.28}
        color={activeRoleConfig.colorBlue}
        roughness={0.38}
        floatSpeed={0.8}
        floatIntensity={0.8}
        rotationIntensity={0.2}
      />

      {/* 2. Small sphere bottom-right */}
      <SatinSphere
        geometry={sphereGeo}
        position={[2.9, -2.3, -2.4]}
        scale={0.68}
        color="#5B9BD5"
        roughness={0.46}
        floatSpeed={1.2}
        floatIntensity={1.0}
        rotationIntensity={0.2}
        isFar={true}
      />

      {/* 3. Tiny accent sphere upper-right */}
      <SatinSphere
        geometry={sphereGeo}
        position={[3.1, 2.2, 0.7]}
        scale={0.42}
        color="#89BCE2"
        roughness={0.35}
        floatSpeed={0.9}
        floatIntensity={0.7}
        rotationIntensity={0.15}
      />

      {/* 3 Pearl-White Spheres */}
      {/* 4. Large top-center */}
      <SatinSphere
        geometry={sphereGeo}
        position={[0.1, 2.7, -2.5]}
        scale={1.75}
        color={activeRoleConfig.colorPearl}
        roughness={0.44}
        floatSpeed={0.6}
        floatIntensity={0.6}
        rotationIntensity={0.1}
        isFar={true}
      />

      {/* 5. Medium-large bottom-left-center */}
      <SatinSphere
        geometry={sphereGeo}
        position={[-2.3, -2.1, 1.1]}
        scale={1.15}
        color="#EEF2F7"
        roughness={0.38}
        floatSpeed={1.0}
        floatIntensity={0.9}
        rotationIntensity={0.2}
      />

      {/* 6. Medium mid-right peeking behind the card */}
      <SatinSphere
        geometry={sphereGeo}
        position={[2.8, 0.2, -1.2]}
        scale={1.02}
        color="#D5DEE8"
        roughness={0.42}
        floatSpeed={0.7}
        floatIntensity={0.7}
        rotationIntensity={0.18}
      />
    </group>
  );
}

export default function LoginScene3D({ pointerRef, role = 'MENTOR' }) {
  const [dpr, setDpr] = useState(1.5);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [sceneLoaded, setSceneLoaded] = useState(false);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return (
    <div
      className={`absolute inset-0 z-0 pointer-events-none transition-opacity duration-1000 ${
        sceneLoaded ? 'opacity-100' : 'opacity-0'
      }`}
      aria-hidden="true"
    >
      <Canvas
        frameloop={isTabHidden ? 'never' : 'always'}
        dpr={dpr}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        camera={{
          position: [0, 0, 9],
          fov: 35,
        }}
        onCreated={() => {
          setSceneLoaded(true);
        }}
        style={{ pointerEvents: 'none' }}
      >
        {/* Drops DPR to 1 if FPS dips */}
        <PerformanceMonitor onDecline={() => setDpr(1)} />

        {/* Soft studio lighting */}
        <hemisphereLight
          args={['#FFFFFF', '#D8E2EE', 0.9]}
        />
        <directionalLight
          position={[-6, 6, 5]}
          intensity={1.4}
          castShadow={false}
        />

        {/* Studio environment for satin reflections */}
        <Suspense fallback={null}>
          <Environment preset="studio" environmentIntensity={0.5} />
        </Suspense>

        <SceneContent pointerRef={pointerRef} role={role} />
      </Canvas>
    </div>
  );
}
