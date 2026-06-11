// Wait for DOM to load
document.addEventListener('DOMContentLoaded', () => {
  initCursorGlow();
  initPhysicsArena();
  initTypingEffect();
  initMagneticButtons();
  initScrollAnimations();
  initFeedbackForm();
});

/* ==========================================================================
   1. Dynamic Cursor Glow
   ========================================================================== */
function initCursorGlow() {
  const glow = document.createElement('div');
  glow.className = 'cursor-glow';
  document.body.appendChild(glow);

  let mouseX = 0;
  let mouseY = 0;
  let currentX = 0;
  let currentY = 0;

  window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });

  // Smooth lerp for glow cursor
  function animateGlow() {
    const dx = mouseX - currentX;
    const dy = mouseY - currentY;
    
    currentX += dx * 0.1;
    currentY += dy * 0.1;

    glow.style.left = `${currentX}px`;
    glow.style.top = `${currentY}px`;
    requestAnimationFrame(animateGlow);
  }
  animateGlow();
}

/* ==========================================================================
   2. Matter.js Zero-Gravity Skills Arena
   ========================================================================== */
function initPhysicsArena() {
  const container = document.getElementById('physics-container');
  if (!container) return;

  // Destructure Matter.js elements
  const { Engine, World, Bodies, Body, Composite, Mouse, MouseConstraint, Events, Vector } = Matter;

  // Create Engine
  const engine = Engine.create({
    gravity: { x: 0, y: 0 } // Zero gravity
  });

  const world = engine.world;

  // Width and height of physics arena
  let width = container.offsetWidth;
  let height = container.offsetHeight;

  // Boundaries (walls) - position them just outside the container boundaries
  const wallThickness = 100;
  const wallOptions = { 
    isStatic: true, 
    restitution: 0.9, 
    friction: 0.1 
  };

  let ground = Bodies.rectangle(width / 2, height + wallThickness / 2, width * 2, wallThickness, wallOptions);
  let ceiling = Bodies.rectangle(width / 2, -wallThickness / 2, width * 2, wallThickness, wallOptions);
  let leftWall = Bodies.rectangle(-wallThickness / 2, height / 2, wallThickness, height * 2, wallOptions);
  let rightWall = Bodies.rectangle(width + wallThickness / 2, height / 2, wallThickness, height * 2, wallOptions);

  Composite.add(world, [ground, ceiling, leftWall, rightWall]);

  // Skill Items configuration
  const pills = Array.from(document.querySelectorAll('.skill-pill'));
  const bodiesMap = [];

  // Initialize skills as Matter.js rectangles matching client dimensions
  pills.forEach((pill, idx) => {
    // Read actual width/height
    const pillWidth = pill.offsetWidth;
    const pillHeight = pill.offsetHeight;

    // Spawn skills in a spread distribution in the center region
    const x = width * 0.2 + Math.random() * (width * 0.6);
    const y = height * 0.2 + Math.random() * (height * 0.6);

    const body = Bodies.rectangle(x, y, pillWidth, pillHeight, {
      restitution: 0.85,  // Bouncy
      frictionAir: 0.015, // Smooth floating decay
      friction: 0.05,
      density: 0.001,
      angle: (Math.random() - 0.5) * 0.5 // Subtle initial rotation
    });

    // Initial force to kickstart floating drift
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.5 + Math.random() * 1.5;
    Body.setVelocity(body, {
      x: Math.cos(angle) * speed,
      y: Math.sin(angle) * speed
    });

    // Store references
    bodiesMap.push({
      element: pill,
      body: body,
      w: pillWidth,
      h: pillHeight
    });

    Composite.add(world, body);
  });

  // Enable Mouse interaction
  // Create matter mouse on the container
  const mouse = Mouse.create(container);
  const mouseConstraint = MouseConstraint.create(engine, {
    mouse: mouse,
    constraint: {
      stiffness: 0.2,
      render: { visible: false }
    }
  });

  Composite.add(world, mouseConstraint);

  // Sync DOM elements to Matter.js bodies and calculate mouse repulsion
  Events.on(engine, 'afterUpdate', () => {
    const mousePos = mouse.position;
    
    bodiesMap.forEach(({ element, body, w, h }) => {
      // Repel skill pills slightly from cursor if mouse is on screen
      if (mousePos.x && mousePos.y) {
        const dx = body.position.x - mousePos.x;
        const dy = body.position.y - mousePos.y;
        const dist = Math.hypot(dx, dy);
        
        // Repulsion zone around mouse (150px radius)
        const repulsionRadius = 160;
        const repulsionForce = 0.0006;
        
        if (dist < repulsionRadius && mouseConstraint.body !== body) {
          const force = (1 - dist / repulsionRadius) * repulsionForce;
          const angle = Math.atan2(dy, dx);
          Body.applyForce(body, body.position, {
            x: Math.cos(angle) * force,
            y: Math.sin(angle) * force
          });
        }
      }

      // Constrain velocity so pills don't shoot off screen at hyperspeed
      const maxSpeed = 8;
      const speed = Math.hypot(body.velocity.x, body.velocity.y);
      if (speed > maxSpeed) {
        Body.setVelocity(body, {
          x: (body.velocity.x / speed) * maxSpeed,
          y: (body.velocity.y / speed) * maxSpeed
        });
      }

      // Keep them drifting if they get completely still (anti-gravity breeze)
      if (speed < 0.1 && mouseConstraint.body !== body) {
        const driftAngle = Math.random() * Math.PI * 2;
        Body.applyForce(body, body.position, {
          x: Math.cos(driftAngle) * 0.00005,
          y: Math.sin(driftAngle) * 0.00005
        });
      }

      // Sync CSS transform
      element.style.transform = `translate(${body.position.x - w / 2}px, ${body.position.y - h / 2}px) rotate(${body.angle}rad)`;
    });
  });

  // Run the engine
  const runner = Matter.Runner.create();
  Matter.Runner.run(runner, engine);

  // Handle Resizing
  window.addEventListener('resize', () => {
    width = container.offsetWidth;
    height = container.offsetHeight;

    // Reposition boundaries
    Body.setPosition(ground, { x: width / 2, y: height + wallThickness / 2 });
    Body.setPosition(ceiling, { x: width / 2, y: -wallThickness / 2 });
    Body.setPosition(leftWall, { x: -wallThickness / 2, y: height / 2 });
    Body.setPosition(rightWall, { x: width + wallThickness / 2, y: height / 2 });

    // Ensure all bodies are swept back into view if resize pushed them out
    bodiesMap.forEach(({ body }) => {
      let nx = body.position.x;
      let ny = body.position.y;
      
      if (nx < 20) nx = 50 + Math.random() * 50;
      if (nx > width - 20) nx = width - 50 - Math.random() * 50;
      if (ny < 20) ny = 50 + Math.random() * 50;
      if (ny > height - 20) ny = height - 50 - Math.random() * 50;

      if (nx !== body.position.x || ny !== body.position.y) {
        Body.setPosition(body, { x: nx, y: ny });
        Body.setVelocity(body, { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2 });
      }
    });
  });

  // Make skills pushable by clicking and dragging directly
  // Matter.js handles dragging automatically via mouseConstraint.
  // Add a nice ripple effect or scale change to the pill being dragged
  Events.on(mouseConstraint, 'startdrag', (e) => {
    const body = e.body;
    const match = bodiesMap.find(item => item.body === body);
    if (match) {
      match.element.classList.add('scale-105', 'border-opacity-100');
      match.element.style.cursor = 'grabbing';
    }
  });

  Events.on(mouseConstraint, 'enddrag', (e) => {
    const body = e.body;
    const match = bodiesMap.find(item => item.body === body);
    if (match) {
      match.element.classList.remove('scale-105', 'border-opacity-100');
      match.element.style.cursor = 'grab';
    }
  });
}

/* ==========================================================================
   3. Glitch Typing Carousel Effect
   ========================================================================== */
function initTypingEffect() {
  const target = document.getElementById('typing-title');
  if (!target) return;

  const roles = [
    "Aspiring Software Developer",
    "Computer Science Student",
    "Creative Technologist",
    "Problem Solver"
  ];

  let roleIdx = 0;
  let charIdx = 0;
  let isDeleting = false;
  let typingSpeed = 100;

  function type() {
    const currentRole = roles[roleIdx];
    
    if (isDeleting) {
      target.textContent = currentRole.substring(0, charIdx - 1);
      charIdx--;
      typingSpeed = 50; // Deletes faster
    } else {
      target.textContent = currentRole.substring(0, charIdx + 1);
      charIdx++;
      typingSpeed = 120; // Normal typing speed
    }

    // Append cursor
    const caret = document.createElement('span');
    caret.className = 'caret';
    target.appendChild(caret);

    // Typing threshold transitions
    if (!isDeleting && charIdx === currentRole.length) {
      // Pause at full word, trigger glitch effect briefly
      typingSpeed = 2000;
      isDeleting = true;
      target.classList.add('glitch');
      target.setAttribute('data-text', currentRole);
      
      setTimeout(() => {
        target.classList.remove('glitch');
      }, 800);

    } else if (isDeleting && charIdx === 0) {
      isDeleting = false;
      roleIdx = (roleIdx + 1) % roles.length;
      typingSpeed = 500; // Pause before typing next word
    }

    setTimeout(type, typingSpeed);
  }

  // Start Typing loop
  setTimeout(type, 1000);
}

/* ==========================================================================
   4. Magnetic Hover Buttons
   ========================================================================== */
function initMagneticButtons() {
  const buttons = document.querySelectorAll('.btn-magnetic');
  
  buttons.forEach(btn => {
    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;

      // Magnetic pull (30% of offset distance)
      btn.style.transform = `translate(${x * 0.35}px, ${y * 0.35}px)`;
      
      // Inside text shifting (optional micro-movement)
      const label = btn.querySelector('.magnetic-text');
      if (label) {
        label.style.transform = `translate(${x * 0.15}px, ${y * 0.15}px)`;
      }
    });

    btn.addEventListener('mouseleave', () => {
      // Smooth reset
      btn.style.transform = 'translate(0px, 0px)';
      const label = btn.querySelector('.magnetic-text');
      if (label) {
        label.style.transform = 'translate(0px, 0px)';
      }
    });
  });
}

/* ==========================================================================
   5. Scroll Entrance Reveals
   ========================================================================== */
function initScrollAnimations() {
  const elements = document.querySelectorAll('.reveal-on-scroll');
  
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.remove('opacity-0', 'translate-y-12');
        entry.target.classList.add('opacity-100', 'translate-y-0');
        observer.unobserve(entry.target); // Trigger once
      }
    });
  }, {
    threshold: 0.15,
    rootMargin: "0px 0px -50px 0px"
  });

  elements.forEach(el => {
    observer.observe(el);
  });
}

/* ==========================================================================
   6. Contact Form Feedback Mocking
   ========================================================================== */
function initFeedbackForm() {
  const form = document.getElementById('contact-form');
  const btn = document.getElementById('form-submit-btn');
  if (!form || !btn) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    
    // Animate button sending
    const originalText = btn.innerHTML;
    btn.innerHTML = `<i data-lucide="loader-2" class="animate-spin w-4 h-4 mr-2"></i> Sending...`;
    lucide.createIcons();
    btn.disabled = true;

    setTimeout(() => {
      // Simulated Success State
      btn.innerHTML = `<i data-lucide="check" class="w-4 h-4 mr-2"></i> Message Sent!`;
      btn.classList.remove('from-cyan-500', 'to-blue-600', 'hover:shadow-cyan-500/20');
      btn.classList.add('bg-green-600', 'border-green-500');
      lucide.createIcons();
      form.reset();

      setTimeout(() => {
        // Reset to original button state
        btn.innerHTML = originalText;
        btn.classList.add('from-cyan-500', 'to-blue-600', 'hover:shadow-cyan-500/20');
        btn.classList.remove('bg-green-600', 'border-green-500');
        btn.disabled = false;
        lucide.createIcons();
      }, 3000);
      
    }, 1500);
  });
}
