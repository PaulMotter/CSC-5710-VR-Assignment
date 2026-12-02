import * as THREE from "three";

import { BoxLineGeometry } from "three/addons/geometries/BoxLineGeometry.js";
import { XRButton } from "three/addons/webxr/XRButton.js";
import { XRControllerModelFactory } from "three/addons/webxr/XRControllerModelFactory.js";
import { RapierPhysics } from "three/addons/physics/RapierPhysics.js";

import { OrbitControls } from "three/addons/controls/OrbitControls.js";

let camera, scene, renderer;
let controller1, controller2;
// DONE keyboard support.
let keyboard;
let controllerGrip1, controllerGrip2;

// DONE added boxes
let room, spheres, boxes, physics;

let rows = 19;
let size = 0.2;
let spacingY = 0.0;
let spacingx = 0.03;

const velocity = new THREE.Vector3();

let count = 0;

init();
await initPhysics();

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x505050);

    // Virtual "controller" driven by the mouse so you can shoot on desktop.
    // Using an Object3D gives it .position, .quaternion and .userData, exactly
    // like the real XR controllers, so handleController() works on it unchanged.
    keyboard = new THREE.Object3D();
    scene.add(keyboard);

    camera = new THREE.PerspectiveCamera(
        50,
        window.innerWidth / window.innerHeight,
        0.1,
        50,
    );
    camera.position.set(0, 1.6, 3);

    room = new THREE.LineSegments(
        new BoxLineGeometry(6, 6, 6, 10, 10, 10),
        new THREE.LineBasicMaterial({ color: 0x808080 }),
    );
    room.geometry.translate(0, 3, 0);
    scene.add(room);

    scene.add(new THREE.HemisphereLight(0xbbbbbb, 0x888888, 3));

    const light = new THREE.DirectionalLight(0xffffff, 3);
    light.position.set(1, 1, 1).normalize();
    scene.add(light);

    //

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setAnimationLoop(animate);
    renderer.xr.enabled = true;
    document.body.appendChild(renderer.domElement);

    //

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.maxDistance = 10;
    controls.target.y = 1.6;
    controls.update();

    document.body.appendChild(
        XRButton.createButton(renderer, {
            optionalFeatures: ["depth-sensing"],
            depthSensing: {
                usagePreference: ["gpu-optimized"],
                dataFormatPreference: [],
            },
        }),
    );

    // controllers

    function onSelectStart() {
        this.userData.isSelecting = true;
    }

    function onSelectEnd() {
        this.userData.isSelecting = false;
    }

    controller1 = renderer.xr.getController(0);
    controller1.addEventListener("selectstart", onSelectStart);
    controller1.addEventListener("selectend", onSelectEnd);
    // Grip/squeeze button resets the scene.
    controller1.addEventListener("squeezestart", resetScene);
    controller1.addEventListener("connected", function (event) {
        this.add(buildController(event.data));
    });
    controller1.addEventListener("disconnected", function () {
        this.remove(this.children[0]);
    });
    scene.add(controller1);

    controller2 = renderer.xr.getController(1);
    controller2.addEventListener("selectstart", onSelectStart);
    controller2.addEventListener("selectend", onSelectEnd);
    // Grip/squeeze button resets the scene.
    controller2.addEventListener("squeezestart", resetScene);
    controller2.addEventListener("connected", function (event) {
        this.add(buildController(event.data));
    });
    controller2.addEventListener("disconnected", function () {
        this.remove(this.children[0]);
    });
    scene.add(controller2);

    // DONE adding keyboard
    keyboard.onSelectStart = onSelectStart;
    keyboard.onSelectEnd = onSelectEnd;
    // Spacebar acts like the controller trigger. Key events are listened for on
    // window because a <canvas> doesn't receive them unless focused.
    window.addEventListener("keydown", (event) => {
        if (event.code !== "Space") return;
        event.preventDefault(); // stop the page from scrolling on space
        if (event.repeat) return; // ignore auto-repeat while held
        keyboard.onSelectStart();
    });
    window.addEventListener("keyup", (event) => {
        if (event.code !== "Space") return;
        event.preventDefault();
        keyboard.onSelectEnd();
    });

    window.addEventListener("keydown", (event) => {
        if (event.code === "KeyR") {
            resetScene();
        }
    });

    // The XRControllerModelFactory will automatically fetch controller models
    // that match what the user is holding as closely as possible. The models
    // should be attached to the object returned from getControllerGrip in
    // order to match the orientation of the held device.

    const controllerModelFactory = new XRControllerModelFactory();

    controllerGrip1 = renderer.xr.getControllerGrip(0);
    controllerGrip1.add(
        controllerModelFactory.createControllerModel(controllerGrip1),
    );
    scene.add(controllerGrip1);

    controllerGrip2 = renderer.xr.getControllerGrip(1);
    controllerGrip2.add(
        controllerModelFactory.createControllerModel(controllerGrip2),
    );
    scene.add(controllerGrip2);

    //

    window.addEventListener("resize", onWindowResize);
}

function resetScene() {
    let color = new THREE.Color();
    let pos = new THREE.Vector3();

    {
        // const matrix = new THREE.Matrix4();
        // const color = new THREE.Color();
        for (let i = 0; i < spheres.count; i++) {
            // const x = Math.random() * 4 - 2;
            // const y = Math.random() * 4;
            // const z = Math.random() * 4 - 2;
            const x = 1000;
            const y = 1000;
            const z = 1000;
            // matrix.setPosition(x, y, z);
            pos.set(x, y, z);
            physics.setMeshPosition(spheres, pos, i);

            // spheres.setMatrixAt(i, matrix);
            spheres.setColorAt(i, color.setRGB(0, Math.random(), 0));
        }
        if (spheres.instanceColor) spheres.instanceColor.needsUpdate = true;
    }

    {
        // const matrix = new THREE.Matrix4();
        // const color = new THREE.Color();

        let index = 0;
        for (let level = 0; level < rows; level++) {
            const y = level * size + level * spacingY;
            let numBoxes = rows - level;
            for (let i = 0; i < numBoxes; i++) {
                const x =
                    (i - numBoxes / 2.0) * size +
                    (i - numBoxes / 2.0) * spacingx;
                const z = -1.2;

                // reset rotation
                const body = boxes.userData.physics.body[index];
                body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); // identity = upright

                // reset position and velocity
                pos.set(x, y, z);
                physics.setMeshPosition(boxes, pos, index);
                boxes.setColorAt(
                    index,
                    color.setRGB(Math.random() / 2.0 + 0.5, 0, Math.random()),
                );
                index++;
            }
            if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
        }
    }
}

function buildController(data) {
    let geometry, material;

    switch (data.targetRayMode) {
        case "tracked-pointer":
            geometry = new THREE.BufferGeometry();
            geometry.setAttribute(
                "position",
                new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3),
            );
            geometry.setAttribute(
                "color",
                new THREE.Float32BufferAttribute([0.5, 0.5, 0.5, 0, 0, 0], 3),
            );

            material = new THREE.LineBasicMaterial({
                vertexColors: true,
                blending: THREE.AdditiveBlending,
            });

            return new THREE.Line(geometry, material);

        case "gaze":
            geometry = new THREE.RingGeometry(0.02, 0.04, 32).translate(
                0,
                0,
                -1,
            );
            material = new THREE.MeshBasicMaterial({
                opacity: 0.5,
                transparent: true,
            });
            return new THREE.Mesh(geometry, material);
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(window.innerWidth, window.innerHeight);
}

async function initPhysics() {
    physics = await RapierPhysics();

    {
        // Floor

        const geometry = new THREE.BoxGeometry(6, 2, 6);
        const material = new THREE.MeshNormalMaterial({
            visible: false,
        });

        const floor = new THREE.Mesh(geometry, material);
        floor.position.y = -1;
        floor.userData.physics = { mass: 0 };
        scene.add(floor);

        // Walls

        const wallPX = new THREE.Mesh(geometry, material);
        wallPX.position.set(4, 3, 0);
        wallPX.rotation.z = Math.PI / 2;
        wallPX.userData.physics = { mass: 0 };
        scene.add(wallPX);

        const wallNX = new THREE.Mesh(geometry, material);
        wallNX.position.set(-4, 3, 0);
        wallNX.rotation.z = Math.PI / 2;
        wallNX.userData.physics = { mass: 0 };
        scene.add(wallNX);

        const wallPZ = new THREE.Mesh(geometry, material);
        wallPZ.position.set(0, 3, 4);
        wallPZ.rotation.x = Math.PI / 2;
        wallPZ.userData.physics = { mass: 0 };
        scene.add(wallPZ);

        const wallNZ = new THREE.Mesh(geometry, material);
        wallNZ.position.set(0, 3, -4);
        wallNZ.rotation.x = Math.PI / 2;
        wallNZ.userData.physics = { mass: 0 };
        scene.add(wallNZ);
    }

    // Spheres
    {
        const geometry = new THREE.IcosahedronGeometry(0.08, 2);
        const material = new THREE.MeshLambertMaterial();

        spheres = new THREE.InstancedMesh(geometry, material, 100);
        spheres.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // will be updated every frame
        spheres.userData.physics = { mass: 1, restitution: 1.1 };
        scene.add(spheres);

        const matrix = new THREE.Matrix4();
        const color = new THREE.Color();

        for (let i = 0; i < spheres.count; i++) {
            // const x = Math.random() * 4 - 2;
            // const y = Math.random() * 4;
            // const z = Math.random() * 4 - 2;
            const x = 1000;
            const y = 1000;
            const z = 1000;
            matrix.setPosition(x, y, z);
            spheres.setMatrixAt(i, matrix);
            spheres.setColorAt(i, color.setRGB(0, Math.random(), 0));
        }
    }
    // Boxes
    {
        // let rows = 17;
        let total = 0;
        for (let i = 1; i <= rows; i++) {
            total += i;
        }

        const geometry = new THREE.BoxGeometry(size, size, size);
        const material = new THREE.MeshLambertMaterial();

        boxes = new THREE.InstancedMesh(geometry, material, total);
        boxes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // will be updated every frame
        boxes.userData.physics = {
            mass: 3,
            restitution: 0.7,
        };
        scene.add(boxes);

        const matrix = new THREE.Matrix4();
        const color = new THREE.Color();

        let index = 0;
        for (let level = 0; level < rows; level++) {
            let height = level * size + level * spacingY;
            const y = height;
            let numBoxes = rows - level;
            for (let i = 0; i < numBoxes; i++) {
                const x =
                    (i - numBoxes / 2.0) * size +
                    (i - numBoxes / 2.0) * spacingx;
                const z = -1.2;

                matrix.setPosition(x, y, z);
                boxes.setMatrixAt(index, matrix);
                boxes.setColorAt(
                    index,
                    color.setRGB(Math.random() / 2.0 + 0.5, 0, Math.random()),
                );
                // boxes.setColorAt(index, color.setHex(0xffffff * Math.random()));
                index++;
            }
        }
    }

    physics.addScene(scene);
}

//

function handleController(controller) {
    if (controller.userData.isSelecting) {
        physics.setMeshPosition(spheres, controller.position, count);

        velocity.x = (Math.random() - 0.5) * 3;
        velocity.y = (Math.random() - 0.5) * 3;
        velocity.z = Math.random() - 9 * 1.5;
        velocity.applyQuaternion(controller.quaternion);

        physics.setMeshVelocity(spheres, velocity, count);

        if (++count === spheres.count) count = 0;
    }
}

function animate() {
    handleController(controller1);
    handleController(controller2);

    // Mouse shooting: fire from the camera's current view.
    camera.getWorldPosition(keyboard.position);
    camera.getWorldQuaternion(keyboard.quaternion);
    handleController(keyboard);

    renderer.render(scene, camera);
}
