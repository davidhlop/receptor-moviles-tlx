const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const JSON5 = require('json5');
const Location = require('./location.js');
const Incident = require('./incident.js');
const Logger = require('./logger.js');
const CivilSecurity = require('./civil-security.js');
const Livink = require('./livink.js');
var os = require('os');

class App {

	//BASE_DIR = "D:/Incidencias";
    BASE_DIR = "Z:/Incidencias";
	civilSecurity;
    livink;
	logger = null;
    SUPERLOGS = true;

	constructor() {
		this.civilSecurity = new CivilSecurity();
        this.livink = new Livink();
		this.logger = Logger.getLogger();
	}

    /**
     * infractionStatus: 0 = no, 1 = yes, -1 = unknown
     **/
    async saveFiles(saveDir, incident, img1, img2, img3) {
        // Helper function to save a single file if it contains data
        const saveFile = async (fileData, filename, isBase64=true) => {
            if (typeof fileData !== "undefined" && fileData && fileData.length > 10) {
            	if (isBase64) {
            		const buffer = Buffer.from(fileData, 'base64');
                	return fsp.writeFile(filename, buffer);
            	} else {
                	return fsp.writeFile(filename, fileData);
            	}
                
            }
            return Promise.resolve('No data to save');
        };      

        // Array of file saving promises
        const metaFileName = incident.infractionStatus == 1 ? ".infraction" : 
            (incident.infractionStatus == 0 ? ".notinfraction" : ".unknowninfraction");
        const filePromises = [
            saveFile(img1, path.resolve(saveDir, incident.lpn + '_' + incident.internalId + '_overview.jpg')),
            saveFile(img2, path.resolve(saveDir, incident.lpn + '_' + incident.internalId + '_lpn.jpg')),
            saveFile(img3, path.resolve(saveDir, incident.lpn + '_' + incident.internalId + '_aux.jpg')),
            saveFile(metaFileName, path.resolve(saveDir, metaFileName), false)
        ];

        // Use Promise.allSettled to wait for all file operations to complete
        const results = await Promise.allSettled(filePromises);

        // Process the results
        const outcome = results.map((result, index) => {
            if (result.status === 'fulfilled') {
                return `File ${index + 1} saved successfully.`;
            } else {
            	//TODO send notification?
                return `Error saving File ${index + 1}: ${result.reason}`;
            }
        });

        return outcome;
    }

    /*getSpeedLimit(locationCode) {
    	return null;
    }*/

    //processJson(jsonString) {
    processJson(json, incident, requestIdentifier, callback) {
        try {
            if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Start");
            //this.logger.info("processJson()")
            //const json = JSON5.parse(jsonString);

            //let incident = new Incident();
            //incident.readJson(json);
            //this.logger.info("Infraction status: " + incident.infractionStatus + 
            	//" S: " + incident.speed + ", SL: " + incident.speedLimit);

            let savePath = path.join(incident.locationCode, incident.year, incident.month, incident.day, incident.internalId); 
            let saveDir = path.resolve(this.BASE_DIR, 
            	incident.locationCode, incident.year, incident.month, incident.day, incident.internalId);

            if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Making dir " + saveDir);
            console.info("Current user. " + os.userInfo().username);
            try {
                console.log("Intento 1");
                fs.mkdirSync(saveDir, { recursive: true });
            } catch (e) {
                console.error("No fue posible crear la carpeta " + saveDir);
            }

            try {
                console.log("Intento 2");
                fs.mkdirSync("Z:\\Incidencias\\UTTM001\\2024\\10\\02\\1727905803879", { recursive: true });
            } catch (e) {
                console.error("No fue posible crear la carpeta " + saveDir);
            }

            try {
                console.log("Intento 4");
                fs.mkdirSync("Z:/Pruebas", { recursive: true });
            } catch (e) {
                console.error("No fue posible crear la carpeta " + saveDir);
            }

            if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Created (sync)?. Continuing");
            
            return fsp.mkdir(saveDir, { recursive: true })
            .then((dirResult) => {
                if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Dir made");

                //Guardar imagenes
                //console.log(JSON.stringify(json));
	            const image1Base64 = json.result.images.normal_img;
	            const image2Base64 = json.result.images.lp_img;
	            const image3Base64 = json.result.images.aux_img;

            	if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Saving files");
            	this.saveFiles(saveDir, incident, image1Base64, image2Base64, image3Base64)
                .then((result) => {
                    if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Files saved");
                	//this.logger.info("Saved OK");

                	if (typeof image1Base64 !== "undefined" && image1Base64 && image1Base64.length > 10) {
                		incident.image1Path = path.join(savePath, incident.lpn + '_' + incident.internalId + '_overview.jpg').replace(/\\/g, '/')
                	}
                	if (typeof image2Base64 !== "undefined" && image2Base64 && image2Base64.length > 10) {
                		incident.image2Path = path.join(savePath, incident.lpn + '_' + incident.internalId + '_lpn.jpg').replace(/\\/g, '/')
                	}
                	if (typeof image3Base64 !== "undefined" && image3Base64 && image3Base64.length > 10) {
                		incident.image3Path = path.join(savePath, incident.lpn + '_' + incident.internalId + '_aux.jpg').replace(/\\/g, '/')
                	}
                    //console.log(result); // Array of messages about the save status of each file
                    //se debe mandar a EDC?
                    /*if ((speedLimit + 11) > speed) {
                        //Loguear que se deberia mandar, en caso que no llegue.
                        dataToSendToEDC.push({
                            //Yes
                        });
                    }*/

                    //Mandar a Civil Security
                    if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Setting to send to Livink");
                    this.civilSecurity.send(incident);
                    callback();
                    if (incident.infractionStatus == 1) {
                        //Infraction
                        this.livink.send(incident);
                        if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Set to send to Livink");
                    } else {
                        if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): NOT sending to livink (bad speed " +
                            incident.speed + " / " + incident.speedLimit +
                        ")");
                    }

                    /*dataToSendToCS.push({
                        //Yes
                    });*/
                })
                .catch((error) => {
                    console.error('An unexpected error occurred:', error);
                });
             })
            .catch((error) => {
                console.error('An unexpected error occurred:', error);
             });

            /*if (!(locationCode in metricsToSend)) {
                metricsToSend[locationCode] = {
                    location: locationCode,
                    camera: cameraId
                };
            }
            this.toProcessFull -= 1;*/
        } catch (e) {
            this.logger.error("Error reading json");
            this.logger.error(e);
            //console.log(JSON.stringify(json));
        }
    }
        
    async helperSaveFile(saveDir, incident, requestIdentifier) {
        // Helper function to save a single file if it contains data
        const doSaveFile = async (fileData, filename) => {
            //this.logger.info(`Writing file ${filename} with ${fileData}`);
            return fsp.writeFile(filename, fileData);
            /*this.logger.info(`No data to save for ${filename}`);
            return Promise.resolve('No data to save');*/
        };

        const name = incident.locationCode + "_" + incident.speed + ".info";

        const filePromises = [
            //doSaveFile(incident.speed, path.resolve(saveDir, ".speed." + incident.speed)),
            //doSaveFile("1234567890", path.resolve(saveDir, "1234567890.txt")),
            //doSaveFile(incident.locationCode, path.resolve(saveDir, ".ut." + incident.locationCode))
            doSaveFile(name, path.resolve(saveDir, name))
        ];

        // Use Promise.allSettled to wait for all file operations to complete
        if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Awaiting helperSaveFile");
        const results = await Promise.allSettled(filePromises);
        if (this.SUPERLOGS) this.logger.warn(requestIdentifier + ": App: Process JSON(): Awaited");

        // Process the results
        const outcome = results.map((result, index) => {
            if (result.status === 'fulfilled') {
                return `File ${index + 1} saved successfully.`;
            } else {
                //TODO send notification?
                return `Error saving File ${index + 1}: ${result.reason}`;
            }
        });

        return outcome;
    }

    getCSSendSize() {
        return this.civilSecurity.dataToSend.length;
    }
}

module.exports = App;