# Sources and rights
## Demo previews

The opening images in `docs/media` and the contact sheet in `demo/gallery.webp` are renders of GeoloJS examples. The gorges, arches, bank shapes, river beds, soil profiles and vegetation use generated geometry. Leaf, fracture and ripple maps are generated in code. No footage, model or texture from another engine's cliff demo is bundled. They illustrate the formation and may differ from the selected variation. The 120 × 30 pixel `demo/swatches.png` is a strip of the four palette samples rendered from the synthetic sandstone, limestone and granite maps and the CC0 Rock Face diffuse map listed below. These previews are only used by the demo. They do not replace the original textures on the meshes.

GeoloJS is distributed under the [MIT license](LICENSE). The following sources are kept separate so consumers can use the geometry without any optional material assets.

## Code

- [threejs-procedural-rocks-cliffs](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs/tree/94629eade34721599755b22243a5b3766f59fa98), Max Liebscher, 2026, MIT. The original copyright and permission notice are retained in LICENSE. The planner, field, compiler, transfer format, triplanar projection, worker client, worker, terrain samplers and regression tests derive from this version. Changes include English labels and comments, host-provided timing, and production checks for both workers.
- [Three.js](https://github.com/mrdoob/three.js/tree/r185), MIT, is an optional peer for adapters and the example. [Three.js license](https://github.com/mrdoob/three.js/blob/r185/LICENSE).
- Vite, TypeScript, Playwright and type declarations are development dependencies. The package lock records their versions and licenses.

## Optional maps

The nine WebP maps come from the [upstream material directory](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs/tree/94629eade34721599755b22243a5b3766f59fa98/public/assets/rock-materials). The upstream project documents generation from synthetic GPT Image albedos on 2026-08-28, followed by derived normal and roughness maps. The upstream MIT license covers these files. The dimensions below describe the intended projection repeat for synthetic surfaces.

| File prefix | Repeat in metres | Source | Rights |
| --- | --- | --- | --- |
| sandstone | 1.20 × 1.20 | [Original synthetic albedo](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs/blob/94629eade34721599755b22243a5b3766f59fa98/public/assets/rock-materials/sandstone-albedo.webp) and derived maps | MIT |
| limestone | 1.10 × 1.10 | [Original synthetic albedo](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs/blob/94629eade34721599755b22243a5b3766f59fa98/public/assets/rock-materials/limestone-albedo.webp) and derived maps | MIT |
| granite | 1.15 × 1.15 | [Original synthetic albedo](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs/blob/94629eade34721599755b22243a5b3766f59fa98/public/assets/rock-materials/granite-albedo.webp) and derived maps | MIT |

Each prefix has an sRGB albedo, a linear OpenGL tangent-space normal and linear roughness. The example alone loads these assets.

### Optional surface scans

| Asset | Measured area | Source | Rights |
| --- | --- | --- | --- |
| Rock Pitted Mossy | 1.00 × 1.00 m at 1,024 × 1,024 px | [Poly Haven](https://polyhaven.com/a/rock_pitted_mossy) · photography by Dimitrios Savva · processing by Rico Cilliers | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) under the [Poly Haven asset license](https://polyhaven.com/license) |
| Rock Face | 2.38 × 2.38 m at 1,024 × 1,024 px | [Poly Haven](https://polyhaven.com/a/rock_face) · photography by Greg Zaal · processing by Dario Barresi | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) under the [Poly Haven asset license](https://polyhaven.com/license) |

The sandstone example projects the original Rock Face diffuse, OpenGL normal and roughness maps at the [measured tile size](https://api.polyhaven.com/info/rock_face). File links and individual rights are in [the asset inventory](public/assets/rock-materials/SOURCE.md). The optional Rock Pitted Mossy scan supplies a separate metre-scale relief layer.

The example uses the unmodified [height](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_pitted_mossy/rock_pitted_mossy_disp_1k.jpg) and [OpenGL normal](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_pitted_mossy/rock_pitted_mossy_nor_gl_1k.jpg) JPEGs as linear data for small weathering features. The image is one metre across. All three materials share the relief maps with different strengths. No scan is required to generate, settle, simplify or color the geometry. The example loads its assets locally and the npm archive contains no maps or models.

## Test data and reading

The field-edge test data contains local metric samples, six paths and an access rectangle, without georeferencing.

The following works informed design choices. No source code, models, images or footage from the presentations or papers are bundled.

- [Svartifoss in Vatnajökull National Park](https://www.vatnajokulsthjodgardur.is/en/areas/skaftafell/destination-svartifoss) and the [study of basalt column surfaces at Svartifoss](https://doi.org/10.1155/2013/482067) informed the column proportions and interrupted partings of the basalt organ.
- The [National Park Service guide to Bryce Canyon](https://www.nps.gov/articles/nps-geodiversity-atlas-bryce-canyon-national-park.htm) informed the joint planes, ledges and retreating fins in the spire study.
- [Roches moutonnées](https://www.antarcticglaciers.org/glacial-geology/glacial-landforms/glacial-erosional-landforms/roches-moutonnees/) informed the contrast between polished granite and the broken lee face. The Wisconsin Department of Natural Resources describes the scoured basalt pools of the [Dalles of the St. Croix River](https://dnr.wisconsin.gov/topic/statenaturalareas/DallesStCroixRiver). The tour uses original procedural examples, with no geographic survey or imagery from these sites.
- The [Kuhstall rock gate](https://www.saechsische-schweiz.de/ausflugsziele/kuhstall), the [Arches National Park geodiversity atlas](https://home.nps.gov/articles/nps-geodiversity-atlas-arches-national-park-utah.htm) and [Durdle Door](https://www.rgs.org/schools/resources-for-schools/jurassic-coast-of-dorset-and-east-devon/lulworth-cove-and-durdle-door) informed the contrasting opening profiles, bedding and exposed feet of the three natural arches. All three are original procedural studies.
- The [Gohrisch soil trail](https://www.umweltbundesamt.de/themen/boden-flaeche/un-jahr-des-bodens/bodenlehrpfad-saechsische-schweiz), [Hessigheim rock gardens](https://lgrbwissen.lgrb-bw.de/geotourismus/landschaftsteile-felsen/gaeulandschaften/hessigheimer-felsengaerten) and [Luisenburg boulder field](https://www.lfu.bayern.de/geologie/bayerns_schoenste_geotope/27/index.htm) informed the placement of plants and the different fracture patterns in Central European rock. These scenes are fictional.
- [Fjord Stone](https://github.com/wrong-nebula/loverocks) and [three-nanite](https://github.com/apekshik/three-nanite) were reviewed for examples of surface masks, protected fracture features and budgeted detail. Neither is a dependency.
- [Modeling Rocky Scenery using Implicit Blocks](https://perso.liris.cnrs.fr/apeytavi/website/publication/hal-04360946/) informed the use of joint planes and bed-dependent implicit volumes. GeoloJS evaluates its own metric field and extracts connected bedrock.
- [Nonequilibrium scale selection mechanism for columnar jointing](https://doi.org/10.1073/pnas.0805132106), Goehring, Mahadevan and Morris, 2009, informed the link between cooling speed and column width. The width range is a chosen design value.
- [Sandstone landforms shaped by negative feedback between stress and erosion](https://doi.org/10.1038/ngeo2209), Bruthans et al., 2014, and the [Bryce Canyon hoodoo page](https://www.nps.gov/brca/learn/nature/hoodoos.htm) informed the necks, caps and bed-dependent retreat of the hoodoos.
- [Ultra-sharp pinnacles sculpted by natural convective dissolution](https://doi.org/10.1073/pnas.2001524117), Huang et al., 2020, informed the tsingy blades. Their crests are kept blunt for game meshes.
- The place names describe visual references. The narrow, inclined walls of the [Breitachklamm](https://www.lfu.bayern.de/geologie/bayerns_schoenste_geotope/31/index.htm) informed the Alpine example. Our own rock scans, including sandstone near Gohrisch, informed the surface profiles. The station plans are invented. The generator and demo include no geometry, textures or images from those scans.
- [Practical Real-Time Hex-Tiling](https://jcgt.org/published/0011/03/05/) informed the optional triangular-lattice blend with shared height and normal offsets and explicit mip gradients.
- [Stochastic Geomorphological Transport for Terrain Erosion Simulation](https://erosiv.studio/publications/stochastic-geomorphological-transport), McDonald and Cordonnier, SIGGRAPH 2026, shows how momentum affects fan spread. Our small single-pass runout heuristic uses the terrain slope, remaining kinetic head and a rolling loss. It does not simulate erosion or sediment exchange.
- [The Technical Art of Uncharted 4](https://advances.realtimerendering.com/other/2016/naughty_dog/) and [The Technical Art of The Last of Us Part II](https://advances.realtimerendering.com/s2020/index.html) informed the treatment of wet surfaces, sheltered crevices and moss at different viewing distances.
- [The Art of Making Vistas](https://gdcvault.com/play/1028957/) informed the separation of silhouette, near-field detail and background. [Rockstar’s sky and lighting presentation](https://advances.realtimerendering.com/s2019/) informed the lighting reference. The example uses a lightweight fog and hemisphere approximation.
- [Mastering Massive Worldbuilding, GDC 2026](https://media.gdcvault.com/gdc2026/Slides/Wenya_He_Mastering_Massive_Worldbuilding.pdf#page=29) shows distributions for cliff vegetation. The example samples eligible rock triangles on a stable metric lattice.
- [Procedural World Generation of Far Cry 5](https://www.gdcvault.com/play/1025215/Procedural-World-Generation-of-Far) was a reference for treating cliffs and freshwater as related parts of the same landscape.
