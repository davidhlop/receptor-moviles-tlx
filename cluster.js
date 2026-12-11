const axios = require('axios');
const winston = require('winston');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const express = require('express');
const bodyParser = require('body-parser');
const fileUpload = require('express-fileupload');
const FormData = require('form-data');
const JSON5 = require('json5')

const cluster = require('node:cluster');
const os = require('node:os');
const process = require('node:process');
const ATApp = require('./app.js')
const Incident = require('./incident.js');
const { log } = require('console');

const SEND_TO_CS_ENABLED = false;

//const RESPOND_IMMEDIATELY = false;
const RESPOND_IMMEDIATELY = false;
const LOG_RECEIVED_FROM=false;
const TEST_WITHOUT_SAVING=false;

const SUPERLOGS = true;

const theAtApp = new ATApp();

const numCPUs = os.availableParallelism();
const MAX_CPUS = 2;
//const MAX_CPUS = 1;
console.log("NumCPUs: " + numCPUs);

if (cluster.isPrimary) {
  console.log("Primary " + process.pid + " running!")

  //Fork em
  for (let i=0; i < numCPUs && i < MAX_CPUS; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    console.log("Worker " + worker.process.pid + " has died (" + code + ", " + signal + "). Restarting...");
    cluster.fork();
  });

  try {
        console.log("Primary. Creating test folder Z:/Pruebas123");
        fs.mkdir("Z:/Pruebas123", { recursive: true }, function(a,b,c) {
            console.log("Done");
            console.log(a,b,c);
        });
    } catch (e) {
        console.error("No fue posible crear la carpeta Pruebas123");
        console.log(e);
    }

    try {
        fs.readdir("Z:/", (err, files) => {
            console.log(err, files);
            /*files.forEach(file => {
              console.log(file);
            });*/
          });
    } catch (e) {
        console.error("No fue posible leer la carpeta Z:/");
        console.log(e);
    }
} else {

    const app = express();

    //let BASE_DIR = "F:/Imagenes VIDAR"
    //let BASE_DIR = "Z:/Imagenes VIDAR"
    //let BASE_DIR = "D:/Imagenes VIDAR"
    let BASE_DIR = "Z:/Imagenes Livink";
    //const UPLOAD_URL = "http://10.26.210.197:90/upload/vidar";//Civil security URL
    const METRICS_URL = "http://104.192.5.59:4040/tlaxcala/upload";//Metrics URL
    const METRICS_URL_QA = "https://dashboard.autotraffic.com.mx/tlaxcala/upload";//Metrics URL

    // parse application/x-www-form-urlencoded
    app.use(bodyParser.urlencoded({ extended: false }))

    // parse application/json
    app.use(bodyParser.json())


    app.use(fileUpload({
        createParentPath: true
    }));

    const myformat = winston.format.combine(
      winston.format.colorize(),
      winston.format.timestamp(),
      winston.format.align(),
      winston.format.printf(info => `${info.timestamp} ${info.level}: ${info.message}`)
    );

    const logger = winston.createLogger({
      transports: [
        new winston.transports.Console({
            format: myformat
        }),
      ]
    });

    const PORT = 4050;

    let infractions = 0;
    let notInfractions = 0;
    let unknownInfractions = 0;
    let received = 0;
    let responded = 0;
    
    app.get('/', function(req, res) {
      console.log("GET");
      res.send("OK");
    });

    let dataToSend = []; //Data received pending to send to Civil Security
    let metricsToSend = []; //Data to send to metrics

    let toProcess = 0;
    let toProcessFull = 0;

    let requestCounter = 0;
    
    app.post('/', function(req, res) {
        let requestIdentifier = requestCounter++;
        try {
            if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Received Read");
            received++;
            if (RESPOND_IMMEDIATELY) {
                //Regresar una respuesta de inmediato
                res.send(""); //9feb24
                responded++;
            }

            let alreadyResponded = false;

            //TESTING, respond immediately if below 100 pending to process full
            /*if ( toProcessFull < 100) {
                res.send("");
                alreadyResponded = true;
                responded++;
            }*/
            
            //Regresar una respuesta de inmediato
            //res.send("");
            
            if (TEST_WITHOUT_SAVING) {
                for (let file in req.files) {
                    let name = req.files[file].name;
                    let id = name.split(".")[0];
                    let filename = path.resolve(BASE_DIR, year.toString(), month.toString(), day.toString(), id, req.files[file].name);

                    let incident = null;
                    if (filename.endsWith(".json")) {
                        try {
                            const jsonString = req.files[file].data.toString("utf8");
                            const parsedJson = JSON5.parse(jsonString);
                            incident = new Incident();
                            incident.readJson(parsedJson);
                            logger.info("Received and read: " + incident.locationCode);
                        } catch (e) {
                            logger.error("Error parsing for at app");
                            logger.error(e);
                        }
                        //logger.info("It's a json");
                    } else {
                        logger.info("Not a JSON!: " + filename);
                    }
                }
                if (!alreadyResponded) res.send("");
                responded++;
                return;
            }

            if(!req.files) {
                var ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress 
                logger.warn(process.pid + ": Data received, but no files sent from " + ip);
                if (typeof ip === "undefined") {
                    console.log(req.headers);
                    console.log(req.headers["x-forwarded-for"]);
                    console.log(req.socket.remoteAddress);
                }
                if (!RESPOND_IMMEDIATELY && !alreadyResponded) {
                    res.send(""); //9feb24
                    responded++;
                }
            } else {
                var ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress 
                if (LOG_RECEIVED_FROM) {
                    logger.info(process.pid + ": Data received with " + 
                    	Object.keys(req.files).length + " files from " + ip +
                    	"(tp:" + toProcess + ", " + toProcessFull + ")");
                }
                //let data = []; 
                toProcess += 1;
                toProcessFull += 1;

                let d = new Date();
                let year = d.getFullYear(); 
                let month = ((d.getMonth()+1) < 10 ? "0" : "") + (d.getMonth()+1);
                let day = (d.getDate() < 10 ? "0" : "") + d.getDate();

                if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Creating directories");
                createDirectories(year, month, day, requestIdentifier, function() {
                    if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Directories created");
                    for (let file in req.files) {
                      let name = req.files[file].name;
                      let id = name.split(".")[0];
                      let filepath = path.resolve(BASE_DIR, year.toString(), month.toString(), day.toString(), id);
                      let filename = path.resolve(BASE_DIR, year.toString(), month.toString(), day.toString(), id, req.files[file].name);

                      //new
                      let incident = null;
                      if (filename.endsWith(".json")) {
                        try {
                            if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Reading json");
                        const jsonString = req.files[file].data.toString("utf8");
                        //theAtApp.processJson(jsonString);


                            // Imprimir JSON original tal como llegó
                    //logger.info(requestIdentifier + ": JSON original (" + req.files[file].name + "):\n" + jsonString);


                            if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Parsing json");
                            const parsedJson = JSON5.parse(jsonString);
                            incident = new Incident();
                            if (SUPERLOGS) logger.warn(requestIdentifier + ": Incident: Reading json");
                            incident.readJson(parsedJson);
                            if (SUPERLOGS) logger.warn(requestIdentifier + ": App: Processing json");

                            //Now after sent to CS, callback functino...
                            theAtApp.processJson(parsedJson, incident, requestIdentifier, function() {
                            	if (incident != null) {
                                    //New path will have subfolders
                                    //infraction, notinfraction, unknown_infraction
                                    let infStatusFolder = "unknown_infraction";
                                    if (incident.infractionStatus == 0) {
                                        infStatusFolder = "not_infraction";
                                        notInfractions++;
                                    } else if (incident.infractionStatus == 1) {
                                        infStatusFolder = "infraction";
                                        infractions++;
                                    } else {
                                        unknownInfractions++;
                                    }
                                    filepath = path.resolve(BASE_DIR, infStatusFolder, year.toString(), month.toString(), day.toString(), id);
                                    filename = path.resolve(BASE_DIR, infStatusFolder, year.toString(), month.toString(), day.toString(), id, req.files[file].name);
                                  }
            
                                  //Cambio 5 de marzo: Guardar JSON solo si es infraccion
                                  if (incident.infractionStatus != 0) {
                                    //!= 0 indica que puede ser 1 (infraccion) o -1 (unknown_infraction)
                                    if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Moving file");
                                    req.files[file].mv(filename, function(err) {
                                        if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Moved");
                                        //logger.info(`YES Saved file ${filename}`)
                                        if (incident != null) {
                                            //logger.info(`Calling helperSaveFile. Infraction Status: ${incident.infractionStatus}`);
                                            theAtApp.helperSaveFile(filepath, incident, requestIdentifier);
                                            toProcess -=1;
                                            if (err) {
                                                logger.error(err);
                                            } else {
                                                addToDataToSend(filename, incident.cameraId, incident.jsonLocationCode);
                                            }
                                        }
                                        
                                        if (!RESPOND_IMMEDIATELY && !alreadyResponded) {
                                            res.send(""); //9feb24
                                            responded++;
                                        }
                                    });
                                  } else {
                                    //En este caso NO es infraccion (infractionStatus = 0), enotnces NO se guarda el JSON
                                    //logger.info(`NOT saving file ${filename}`)
                                    if (incident != null) {
                                        //logger.info(`Calling helperSaveFile. Infraction Status: ${incident.infractionStatus}`);
                                        theAtApp.helperSaveFile(filepath, incident, requestIdentifier);
                                        toProcess -=1;
                                        addToDataToSend(filename, incident.cameraId, incident);
                                    }
                                   
                                    if (!RESPOND_IMMEDIATELY && !alreadyResponded) {
                                        res.send(""); //9feb24
                                        responded++;
                                    }
                                  }
            
                                  logger.info(`${process.pid}: Infractions: ${infractions}, Not infractions: ${notInfractions}, Unknown: ${unknownInfractions}, TP: ${toProcess}, TPF: ${toProcessFull}, R/R: ${received}/${responded}, CSL: ${theAtApp.getCSSendSize()}`);
                            });
                        } catch (e) {
                            logger.error("Error parsing for at app");
                            logger.error(e);
                        }
                        //logger.info("It's a json");
                      } else {
                        logger.info("Not a JSON!: " + filename);
                        /*req.files[file].mv(filename, function(err) {
                            logger.warn("Temporal: Saved " + filename);
                        });*/
                        //UT421, notificar
                      }

                      /*if (incident != null) {
                        //New path will have subfolders
                        //infraction, notinfraction, unknown_infraction
                        let infStatusFolder = "unknown_infraction";
                        if (incident.infractionStatus == 0) {
                            infStatusFolder = "not_infraction";
                            notInfractions++;
                        } else if (incident.infractionStatus == 1) {
                            infStatusFolder = "infraction";
                            infractions++;
                        } else {
                            unknownInfractions++;
                        }
                        filepath = path.resolve(BASE_DIR, infStatusFolder, year.toString(), month.toString(), day.toString(), id);
                        filename = path.resolve(BASE_DIR, infStatusFolder, year.toString(), month.toString(), day.toString(), id, req.files[file].name);
                      }

                      //Cambio 5 de marzo: Guardar JSON solo si es infraccion
                      if (incident.infractionStatus != 0) {
                        //!= 0 indica que puede ser 1 (infraccion) o -1 (unknown_infraction)
                        if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Moving file");
                        req.files[file].mv(filename, function(err) {
                            if (SUPERLOGS) logger.warn(requestIdentifier + ": Cluster: Moved");
                            //logger.info(`YES Saved file ${filename}`)
                            if (incident != null) {
                                //logger.info(`Calling helperSaveFile. Infraction Status: ${incident.infractionStatus}`);
                                theAtApp.helperSaveFile(filepath, incident, requestIdentifier);
                                toProcess -=1;
                                if (err) {
                                    logger.error(err);
                                } else {
                                    addToDataToSend(filename, incident.cameraId, incident.jsonLocationCode);
                                }
                            }
                            
                            if (!RESPOND_IMMEDIATELY && !alreadyResponded) {
                                res.send(""); //9feb24
                                responded++;
                            }
                        });
                      } else {
                        //En este caso NO es infraccion (infractionStatus = 0), enotnces NO se guarda el JSON
                        //logger.info(`NOT saving file ${filename}`)
                        if (incident != null) {
                            //logger.info(`Calling helperSaveFile. Infraction Status: ${incident.infractionStatus}`);
                            theAtApp.helperSaveFile(filepath, incident, requestIdentifier);
                            toProcess -=1;
                            addToDataToSend(filename, incident.cameraId, incident.jsonLocationCode);
                        }
                       
                        if (!RESPOND_IMMEDIATELY && !alreadyResponded) {
                            res.send(""); //9feb24
                            responded++;
                        }
                      }

                      logger.info(`${process.pid}: Infractions: ${infractions}, Not infractions: ${notInfractions}, Unknown: ${unknownInfractions}, TP: ${toProcess}, TPF: ${toProcessFull}, R/R: ${received}/${responded}, CSL: ${theAtApp.getCSSendSize()}`);*/
                      
                      
                      
                      
                      
                      
                      
                      
                      
                      
                      
                      
                      
                      /*req.files[file].mv(filename, function(err) {
                        logger.info(`Saved file ${filename}`)
                        if (incident != null) {
                            //logger.info(`Calling helperSaveFile. Infraction Status: ${incident.infractionStatus}`);
                            theAtApp.helperSaveFile(filepath, incident);
                        }
                      	toProcess -=1;
                        if (err) {
                            logger.error(err);
                        } else {
                           addToDataToSend(filename);
                        }
                        if (!RESPOND_IMMEDIATELY) {
                            res.send(""); //9feb24
                        }
                      });*/
                    }
                });
            }
        } catch (err) {
            logger.error(err);
            try {res.send("");} catch (x) {}
            responded++;
        }
    });

    function addToDataToSend(filename, cameraId, incident) {
        if (filename.endsWith(".json")) {
            //let contents = fs.readFileSync(filename);
            /*fs.readFile(filename, 'utf8', function(err, contents){
                let json = JSON5.parse(contents);
            });*/
            try {
                //let json = JSON5.parse(contents);
                /*let internalId = json.result.ID;
                let ft = json.result.capture.frametime;*/
                /*let readDate = ft.substring(0,4) + "-" + ft.substring(4,6) + "-" + ft.substring(6,8) +
                    " " + ft.substring(9,11) + ":" + ft.substring(11,13) + ":" + ft.substring(13,15);
                let lpn = json.result.anpr.text;
                let make = json.result.mmr.make;
                let model = json.result.mmr.model;
                let submodel = json.result.mmr.submodel;
                let category = json.result.mmr.category;
                let color = json.result.mmr.color;
                let speed = Math.abs(parseInt(json.result.trigger.speed));
                let speedLimit = Math.abs(parseInt(json.result.trigger.speed_limit));
                let lane = json.result.zone_name;*/

                //let cameraId = json.result.cameraid;
                //let locationCode = json.result.locationCode;

                /*let form = new FormData();
                form.append('token', 'xPkCFJ03v5tipjI904aagEQmeLBMQV');
                form.append('device', cameraId);
                form.append('location', locationCode);
                form.append('cameraId', cameraId);
                form.append('readDate', readDate);
                form.append('internalId', internalId);
                form.append('speedLimit', speedLimit);
                form.append('speed', speed);
                form.append('lpn', lpn);
                form.append('make', make);
                form.append('model', model);
                form.append('submodel', submodel);
                form.append('category', category);
                form.append('color', color);
                form.append("lane", lane);*/

                /*let image1Base64 = json.result.images.normal_img;
                let image2Base64 = json.result.images.lp_img;
                let image3Base64 = json.result.images.aux_img;*/

                /*if (image1Base64 != null && image1Base64.length > 10) {
                    //let file = DataURIToBlob("data:image/jpeg;base64," + image1Base64);
                    let buffer = Buffer.from(image1Base64, 'base64');
                    form.append('file', buffer, 'file_overview.jpg');
                }

                if (image2Base64 != null && image2Base64.length > 10) {
                    //let file = DataURIToBlob("data:image/jpeg;base64," + image2Base64);
                    let buffer = Buffer.from(image2Base64, 'base64');
                    form.append('file2', buffer, 'file_lpn.jpg');
                }
                if (image3Base64 != null && image3Base64.length > 10) {
                    //let file = DataURIToBlob("data:image/jpeg;base64," + image3Base64);
                    let buffer = Buffer.from(image3Base64, 'base64');
                    form.append('file3', buffer, 'file_aux.jpg');
                }*/

                /*const requestConfig = {
                  headers: {
                    ...form.getHeaders()
                  }
                };*/

                /*if (SEND_TO_CS_ENABLED) {
	                dataToSend.push({
	                    url: UPLOAD_URL,
	                    form: form,
	                    requestConfig: requestConfig
	                });
	            }*/
    
                if (!(incident.locationCode in metricsToSend)) {
                    metricsToSend[incident.locationCode] = {
                        location: incident.jsonLocationCode,
                        camera: cameraId,
                        frameTime: incident.frameTime,
                        frameTimeMs: incident.frameTimeMs,
                        port: PORT,
                        internalId: incident.internalId,
                        // imagesCsv: incident.imagesCsv,
                        // ipAddress: ipAddress
                    };
                }
                toProcessFull -= 1;
            } catch (e) {
                console.log(e);
                //console.log(contents.toString());
                //toProcessFull -= 1;
            }
        }
    }

    let directoriesCreated = {};

    function createDirectories(year, month, day, requestIdentifier, callback) {
        console.log("Current user in cluser.js: " + os.userInfo().username);
        if (!(year+"/"+month+"/"+day in directoriesCreated)) { //only if not in dirs created cache
            if (SUPERLOGS) logger.warn(requestIdentifier + ": Directory not in cache. Creating...");
            let baseDir = BASE_DIR;
        let dir = baseDir + "/" + year + "/" + month + "/" + day;
        fs.mkdir(dir, { recursive: true }, callback);
        logger.warn(requestIdentifier + ": Directory " + dir + " created and added to cache");
            if (!(year+"/"+month+"/"+day in directoriesCreated)) { //still not here XD add
                directoriesCreated[year+"/"+month+"/"+day] = 1;
              }
        } else {
          if (SUPERLOGS) logger.warn(requestIdentifier + ": Directory in cache :)");
          callback();
        }
    }

    const UPLOAD_TO_CS_TIMEOUT = 5*1000; //5 secs
    const UPLOAD_METRICS_TIMEOUT = 10000; //10 secs

    currentUrl = null;
    currentForm = null;
    currentRequestConfig = null;

    function uploadToCivilSecurity() {
        console.log(process.pid + ": uploadData(). Size: " + dataToSend.length);
        if (dataToSend.length > 0) {
            let requestsCS = [];
            const maxToSendToCs = 35;
            let numSentToCs = 0;
            while (dataToSend.length > 0 && numSentToCs < maxToSendToCs) {
                var data = dataToSend.shift();
                currentUrl = data.url;
                currentForm = data.form;
                currentRequestConfig = data.requestConfig;
                requestsCS.push(axios.post(currentUrl, currentForm, currentRequestConfig));
                numSentToCs++;
            }
            logger.info(process.pid + ": Sending " + requestsCS.length + " requests to Civil Security...");
            //numSentToCs += requestsCS.length;
            try {
                axios.all(requestsCS)
                .then((responses) => {
                    responses.forEach((resp) => {
                        logger.info("Response received");
                        /*if (Math.random() < 0.2) {
                            console.log(resp);
                        }*/
                    });
                    logger.info(process.pid + ": Finished sending to CS. Setting timeout...");
                    setTimeout(uploadToCivilSecurity, 1);
                })
                .catch(error => { 
                    logger.warn(process.pid + ": Warn sending to CS");
                    logger.warn(error);
                    setTimeout(uploadToCivilSecurity, 1);
                });
            } catch (e) {
                logger.error(process.pid + ": Exception sending to CS");
                setTimeout(uploadToCivilSecurity, 1);
            }
            
        } else {
            //logger.info(process.pid + ": Nothing to send to CS. Setting timeout...");
            setTimeout(uploadToCivilSecurity, UPLOAD_TO_CS_TIMEOUT);
        }
    }

    // function uploadMetrics() {
    //     //console.log(process.pid + ": uploadMetrics(). Size: " + metricsToSend.length);
    //     let requestsMetrics = [];
    //     for (var key in metricsToSend) {
    //         if (metricsToSend.hasOwnProperty(key)) {
    //             var data = metricsToSend[key];
    //             currentUrl = METRICS_URL;
    //             requestsMetrics.push(axios.post(currentUrl, {
    //                 project: "4",
    //                 event: "location-last-received",
    //                 location: data.location,
    //                 camera: data.camera,
    //                 cameraType: "VIDAR"
    //             }));

    //             requestsMetrics.push(axios.post(currentUrl, {
    //                 project: "4",
    //                 event: "location-last-received",
    //                 location: data.location,
    //                 camera: data.camera,
    //                 cameraType: "VIDAR"
    //             }));
    //         }
    //     }

    //     metricsToSend = [];

    //     if (requestsMetrics.length > 0) {
    //         //logger.info(process.pid + ": Sending " + requestsMetrics.length + " requests to Metrics...");
    //         try {
    //             axios.all(requestsMetrics)
    //             .then((responses) => {
    //                 /*responses.forEach((resp) => {
    //                     logger.info(process.pid + ": Metrics Response received");
    //                 });*/
    //                 //logger.info(process.pid + ": " + responses.length + " Metrics responses received");
    //                 //logger.info(process.pid + ": Finished sending to Metrics. Setting timeout...");
    //                 setTimeout(uploadMetrics, UPLOAD_METRICS_TIMEOUT);
    //             })
    //             .catch(error => { 
    //                 logger.warn(process.pid + ": Warn sending to Metrics");
    //                 logger.warn(error);
    //                 console.log(error);
    //                 setTimeout(uploadMetrics, UPLOAD_METRICS_TIMEOUT);
    //             });
    //         } catch (e) {
    //             logger.error(process.pid + ": Exception sending to Metrics");
    //             setTimeout(uploadMetrics, UPLOAD_METRICS_TIMEOUT);
    //         }
    //     } else {
    //         //logger.info(process.pid + ": Nothing to send to Metrics. Setting timeout...");
    //         setTimeout(uploadMetrics, UPLOAD_METRICS_TIMEOUT);
    //     }
    // }

    function uploadMetrics() {
    if (!METRICS_URL && !METRICS_URL_QA) return;
    //logger.info("Intento de envío a Dashboards");
    if (Object.keys(metricsToSend).length === 0) {
        setTimeout(uploadMetrics, UPLOAD_METRICS_TIMEOUT);
        return;
    }

    let array = Object.values(metricsToSend).map(data => ({
        project: "4",
        event: "location-last-received",
        location: data.location,
        camera: data.camera,
        cameraType: "VIDAR",
        frameTime: data.frameTime,
        frameTimeMs: data.frameTimeMs,
        port: PORT,
        internalId: data.internalId,
        // imagesCsv: data.imagesCsv,
        // ipAddress: data.ipAddress
    }));

    metricsToSend = {};

 const sendToUrl = (url, label, item) => {
    return axios.post(url, item)
        .then(() => {
            logger.warn(`${process.pid}: Envío realizado correctamente (${label}) - location: ${item.location}`);
        })
        .catch((error) => {
            logger.error(`${process.pid}: Error al enviar métricas a ${label}: ${error.message}`);
            logger.error(error);
        });
};

    const promises = array.flatMap(item => {
        const perItem = [];
        // if (METRICS_URL)    perItem.push(sendToUrl(METRICS_URL,    "PROD", item));
        if (METRICS_URL_QA) perItem.push(sendToUrl(METRICS_URL_QA, "PROD",   item));
        return perItem;
    });

    Promise.all(promises).then(() => {
        setTimeout(uploadMetrics, UPLOAD_METRICS_TIMEOUT);
    });
}

    

    /*if (SEND_TO_CS_ENABLED) {
        setTimeout(uploadToCivilSecurity, UPLOAD_TO_CS_TIMEOUT);
    }*/
    setTimeout(uploadMetrics, UPLOAD_METRICS_TIMEOUT);

    app.listen(PORT, () => {
      logger.info(`Worker ${process.pid} started`);
    })
}