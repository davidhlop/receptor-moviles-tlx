class Location {

    constructor() {

    }

	/**
     * Convert a json location code to a formatted location code.
     * E.g.
     *     Loc UT 213 converted to UT213
     *     Loc UT009B converted to UT009B
     *     Loc UT 019 f8_dc_7a_2b_a2_33 converted to UT019
     *     Loc UT19 converted to UT019
     * @param {*} jsonLocationCode 
     * @returns the formatted location code
     */
	static getLocationCode(jsonLocationCode) {
        try {
            let locationCode = jsonLocationCode;
            if (!(locationCode.indexOf("UTTM") > -1)) {
            	console.log(" * * * Location code " + locationCode + " doesn't start with UTTM");
            	if (locationCode.indexOf("UT") == 0) {
            		console.log(" * * * Replaceing UT with UTTM");
            		locationCode = locationCode.replace("UT", "UTTM");
            	}
            }
            while (locationCode.indexOf("UTTM ") > -1) {
                locationCode = locationCode.replace("UTTM ", "UTTM");
            }
            locationCode = locationCode.split(" ")[0].split("_")[0];
            locationCode = locationCode.toUpperCase().replace("UTTM", "").trim();
            const intSection = parseInt(locationCode);
            let remaining = "";
            if (locationCode.endsWith("B")) {
                remaining = "B";
            } else if (locationCode.endsWith("A")) {
                remaining = "A";
            }

            locationCode = intSection.toString().padStart(3, "0") + remaining;
            return "UTTM" + locationCode;
        } catch (e) {
            this.logger.error("Error converting jsonLocationCode " + jsonLocationCode + " to a good form");
            //Send notification
            return jsonLocationCode;
        }
    }


    static getLocationSpeedLimit(locationCode) {
        console.log(locationCode)
    	try {
	        let speedLimits = [
	            //{ code: "UTT123", limit: 100 },
                { code: "UTT001", limit: 110 },
                { code: "UTT002", limit: 110 },
                { code: "UTT003", limit: 110 },
                { code: "UTT004", limit: 110 },
                { code: "UTT005", limit: 80 },
                { code: "UTT006", limit: 80 },
                { code: "UTTM001", limit: 80},
                { code: "UTTM003", limit: 40},

                { code: "UTTM004", limit: 90},
                { code: "UTTM002", limit: 90},
                { code: "UTTM006", limit: 90},



                { code: "UTTM007", limit: 110},
      
                { code: "UTTM005", limit: 80},
                { code: "UTTM009", limit: 110}

	        ];

	        //console.log("Looking for it: " + locationCode);
	        const result = speedLimits.find(obj => obj.code === locationCode);
	        //console.log("Found: " + result);
	        const limit = typeof result !== "undefined" ? result.limit : -1;
	        if (limit == -1) {
	        	console.log("******************************");
	        	console.log("** LIMITE DE " + locationCode + " NO ENCONTRADO **");
	        	console.log("******************************");
	        }
	        return limit;

        } catch (e) {
        	console.log("catch...");
        	return -1;
		}
    }

}

module.exports = Location;